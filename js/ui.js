/* ui.js — Rendu et interactions de toutes les vues. Voix FR à la première personne
   utilisateur, active, cohérente (cf. brief copy). Aucun rendu de logique métier ici :
   on consomme Logic + Store. */
(function () {
  const S = () => Store.State;
  const app = () => document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let route = 'home';
  let timer = null; // { total, remaining, interval, exId }

  // ---- icônes tabbar (inline, offline) ----
  const IC = {
    home: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg>',
    volume: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 20V9M12 20V4M19 20v-7"/></svg>',
    train: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
    progress: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5-5 4 4 8-8"/><path d="M21 8v4M21 8h-4"/></svg>',
    food: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v8a2 2 0 0 0 2 2v8"/><path d="M5 3v5M9 3v5"/><path d="M17 21V3c-2.2 1.2-3 3.6-3 7h3"/></svg>',
    more: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
  };
  const glyph = path => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="${path}"/></svg>`;
  const TABS = [
    ['home','Aujourd’hui',glyph('M4 5h16v16H4z M8 3v4m8-4v4M4 10h16M8 15h3')],
    ['train','Programme',glyph('M2 10v4m3-8v12m3-10v8M8 12h8m0-4v8m3-10v12m3-8v4')],
    ['progress','Progrès',IC.volume],
    ['food','Nutrition',glyph('M3 10h18a9 9 0 0 1-18 0M9 21h6M10 7Q8 4 11 2m4 5q-2-2 0-4')]
  ];

  // La barre n'est construite qu'une fois : on ne fait ensuite que déplacer l'état actif,
  // ce qui laisse les transitions CSS (index glissant, icône) jouer.
  const tabOf = (r) => r === 'session' ? 'home' : r === 'program' ? 'train' : r === 'volume' ? 'progress' : r;
  function renderTabs() {
    const tb = document.getElementById('tabbar'); tb.hidden = false;
    if (!tb.firstElementChild) tb.innerHTML = TABS.map(([r, label, ic]) => `<button data-nav="${r}"><span class="ic">${ic}</span>${label}</button>`).join('');
    const idx = TABS.findIndex(t => t[0] === tabOf(route));
    tb.querySelectorAll('button').forEach((b, i) => { if (i === idx) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    tb.style.setProperty('--tab-i', Math.max(0, idx)); tb.style.setProperty('--tab-on', idx < 0 ? 0 : 1);
  }

  // Navigation réelle : l'entrée de vue (direction + cascade) ne joue QUE ici,
  // jamais sur un simple re-render d'état.
  const ROUTE_ORDER = ['home', 'train', 'program', 'volume', 'progress', 'food', 'more'];
  let enterDir = 0;
  function go(r) {
    const a = ROUTE_ORDER.indexOf(route), b = ROUTE_ORDER.indexOf(r);
    enterDir = (a < 0 || b < 0 || a === b) ? 0 : Math.sign(b - a);
    if (timer && r !== 'session') compactTimer(true);
    route = r; render(true); window.scrollTo(0, 0);
    if (r === 'session' && S().draft) requestWake(); else if (!timer) releaseWake();
  }

  // Graduations d'un cadran (60 traits, 12 majeurs) — motif signature.
  function dialTicks(c, rOut, rMaj, rMin) {
    let o = '';
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * 2 * Math.PI, maj = i % 5 === 0, r = maj ? rMaj : rMin, sx = Math.sin(a), cx = Math.cos(a);
      o += `<line class="tk${maj ? ' maj' : ''}" x1="${(c + rOut * sx).toFixed(1)}" y1="${(c - rOut * cx).toFixed(1)}" x2="${(c + r * sx).toFixed(1)}" y2="${(c - r * cx).toFixed(1)}"/>`;
    }
    return o;
  }

  // Indicateur glissant des segments : repart de la position précédente après un re-render.
  const segLast = {};
  function syncSegs() {
    document.querySelectorAll('.seg2[data-seg]').forEach(el => {
      const k = el.dataset.seg, cur = +el.dataset.i;
      if (segLast[k] != null && segLast[k] !== cur) { el.style.setProperty('--i', segLast[k]); void el.offsetWidth; }
      el.style.setProperty('--i', cur); segLast[k] = cur;
    });
  }
  // Jauge de séance : la barre repart de sa valeur précédente ; l'horloge écoulée bat chaque seconde.
  const fmtElapsed = (iso) => { const t = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sec = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(sec).padStart(2, '0'); };
  let gaugeLast = null;
  function syncGauge() {
    const f = document.getElementById('sess-fill'); if (!f) { gaugeLast = null; return; }
    const cur = +f.dataset.frac;
    if (gaugeLast != null && gaugeLast !== cur) { f.style.transform = `scaleX(${gaugeLast})`; void f.offsetWidth; }
    f.style.transform = `scaleX(${cur})`; gaugeLast = cur;
  }
  setInterval(() => { const el = document.getElementById('elapsed'); if (el) el.textContent = fmtElapsed(el.dataset.start); }, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && route === 'session' && S().draft) { wakeLock = null; requestWake(); } });
  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // =====================================================================
  //  RENDER dispatch
  // =====================================================================
  function render(enter, soft) {
    const v = { home: viewHome, session: viewSession, volume: viewVolume, train: viewTrain, progress: viewProgress, food: viewFood, more: viewMore, program: viewProgram }[route] || viewHome;
    const previous = app().querySelector('.solo')?.dataset.exercise;
    app().dataset.route = route;
    app().innerHTML = `<div class="view${enter === true ? ' enter' : ''}${soft ? ' soft' : ''}" data-dir="${enter === true ? enterDir : 0}">${topbar()}${v()}</div>`;
    const current = app().querySelector('.solo');
    if (previous && current && previous !== current.dataset.exercise) {
      current.classList.add('eq-switch');
      current.style.setProperty('--shift',Number(previous)>Number(current.dataset.exercise)?'-16px':'16px');
    }
    if(timer) {
      if(route==='session') {
        app().querySelector('.eq-progress')?.after(timer.node);
        syncRestControls();
      }
      else app().prepend(timer.node);
    }
    renderTabs(); syncSegs(); syncGauge(); syncFx();
    if (route === 'home' || route === 'progress') goalSweep();
  }
  const topbar = () => route==='session' ? '' : `<div class="eq-top">
    <h1>${({home:'Aujourd’hui',more:'Réglages',progress:'Progrès',volume:'Progrès',food:'Nutrition',train:'Programme',program:'Mes séances'})[route]}</h1>
    <button data-nav="${route==='more'?'home':'more'}" aria-label="${route==='more'?'Accueil':'Réglages'}">${route==='more'?IC.home:glyph('M3 5h18M3 12h18M3 19h18M8 3v4m8 3v4M7 17v4')}</button></div>
    ${['volume','progress'].includes(route)?`<div class="eq-tabs"><button data-nav="progress" aria-pressed="${route==='progress'}">Progrès</button><button data-nav="volume" aria-pressed="${route==='volume'}">Volume</button></div>`:''}`;

  // =====================================================================
  //  1) ACCUEIL — "Aujourd'hui" : une thèse, une réponse directe
  // =====================================================================
  function viewHome() {
    const draft = S().draft;
    const since=Logic.regularityDays(4)[0].date;
    const total=S().sessions.filter(s=>new Date(s.date)>=since).length;
    const hasGoals=S().goals.some(g=>!g.archived);
    const t = draft || Store.todayTemplate();
    const blocks = draft ? draft.blocks.map(b => ({ ...b, sets: b.sets.length })) : Logic.activeBlocks(t);
    const est = Logic.estimateMinutes(blocks);
    const cardio = +(draft?.cardio?.duration ?? S().settings.cardioDefault.duration);
    const count = blocks.reduce((sum, b) => sum + b.sets, 0);
    const logged = draft?.blocks.reduce((sum, b) => sum + b.sets.filter(s => s.done).length, 0) || 0;
    const dl = Logic.deloadStatus();
    const fatigue4 = Logic.fatigueSuggests4Day();

    const status = [];
    if (dl.active) status.push('<span class="chip warn">Deload en cours</span>');
    else if (dl.due) status.push('<span class="chip warn">Deload conseillé</span>');
    const lastCk = S().sessions.filter(s => s.checkin).slice(-1)[0];
    if (lastCk && (lastCk.checkin.energy === 1 || lastCk.checkin.sleep === 1)) status.push('<span class="chip warn">Fatigue élevée</span>');

    const up = Store.upcoming(3).slice(1);
    const cta = draft
      ? `<button class="btn primary block cta" data-nav="session">Reprendre ${esc(draft.name)}</button>`
      : `<button class="btn primary block cta" data-action="start-picker">Démarrer</button>`;

    return `
    ${banners(dl, fatigue4)}
    <section class="hero">
      <div class="hero-main">
        <div>
          <div class="eyebrow">${draft ? 'En cours' : 'Séance du jour'} · ${esc(t.code || 'Séance')}</div>
          <h1 class="session-name">${esc(t.name)}</h1>
          <div class="focus">${esc(t.focus || '')}</div>
        <div class="eq-est">${est} min · ${blocks.length} exercices<br>${draft?logged+' / '+count+' séries':'+ '+cardio+' min de cardio'}</div></div></div>
      ${status.length ? '<div class="status">' + status.join('') + '</div>' : ''}
      ${cta}
    </section>

    <div class="between mt22 mb8"><h2 class="queue-title">Séances suivantes</h2>
      <button class="btn ghost sm" data-action="reorder">Changer de séance</button></div>
    <div class="upnext">
      ${up.map((x, i) => `<button class="mini" data-action="preview-session" data-id="${esc(x.id)}">
        <span class="k">0${i + 1}</span>
        <span class="grow0"><b class="n">${esc(x.name)}</b><span class="muted">${esc(x.focus || '')}</span></span>
        <span class="num">≈ ${Logic.estimateMinutes(Logic.activeBlocks(x))} min</span>
        <span aria-hidden="true">›</span></button>`).join('')}
    </div>

    ${hasGoals?goalsHomeCard():''}
    ${energyHomeCard()}
    <section class="home-reg">
      <button data-nav="progress"><b>Régularité</b><br>${total} séance${total>1?'s':''} en quatre semaines</button>
      ${weekRow()}
      ${!hasGoals?'<button class="btn ghost sm" data-action="goal-new">+ Objectif</button>':''}
    </section>`;
  }

  // Progression de la semaine en cours (lundi → dimanche) face à l'objectif du programme.
  function weekRow() {
    const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
    const n = S().sessions.filter(x => new Date(x.date) >= mon).length;
    const target = Math.min(7, Math.max(1, Store.currentOrder().length));
    return `<div class="week"><span>Semaine</span><span class="segs">${Array.from({ length: target }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><b>${n}/${target}</b></div>`;
  }

  function banners(dl, fatigue4) {
    let out = '';
    if (dl.due) out += `<div class="banner amber mb12"><div><div class="ttl">${dl.reason === 'stagnation' ? `${dl.stalled} exercices bloqués malgré le RIR et les séries` : 'Plusieurs check-ins fatigués cette quinzaine'}</div><div class="body">Une semaine allégée (mêmes charges, −40 % de séries) peut aider à récupérer. C’est un outil de gestion de la fatigue, pas un accélérateur : une semaine d’arrêt n’a pas fait gagner plus de muscle dans l’essai qui l’a testé (Coleman 2024).</div><div class="acts"><button class="btn steel sm" data-action="apply-deload">Alléger cette semaine</button><button class="btn ghost sm" data-action="dismiss-deload">Plus tard</button></div></div></div>`;
    if (dl.active) out += `<div class="banner info mb12"><div><div class="ttl">Semaine de deload active</div><div class="body">Volume réduit de 40 %. Reste sur tes charges, laisse le corps récupérer.</div></div></div>`;
    if (fatigue4) out += `<div class="banner amber mb12"><div><div class="ttl">Deux check-ins fatigués d’affilée</div><div class="body">Tu peux passer en mode 4 jours (Upper/Lower) le temps de récupérer. Rien n’est perdu, tu reviendras au 6 jours quand tu veux.</div><div class="acts"><button class="btn steel sm" data-action="to-4day">Passer en 4 jours</button><button class="btn ghost sm" data-action="dismiss-fatigue">Rester en 6 jours</button></div></div></div>`;
    return out;
  }

  function miniRegularity() {
    const days = Logic.regularityDays(4);
    const today = new Date().toDateString();
    return `<div class="cal mt10">${days.map(d => `<div class="d ${d.done ? 'done' : ''} ${d.date.toDateString() === today ? 'today' : ''}"></div>`).join('')}</div>`;
  }

  // =====================================================================
  //  2) SÉANCE ACTIVE — déroulé ordonné + log + timer + progression
  // =====================================================================
  let listMode = false, focusBlock = null;
  function activeIndex(d) {
    const chosen = d.blocks.indexOf(focusBlock);
    if (chosen >= 0 && focusBlock.sets.some(s => !s.done)) return chosen;
    return d.blocks.findIndex(b => b.sets.some(s => !s.done));
  }

  function focusCard(b,i) {
    const ex = S().ex(b.exId), s = b.sets.findIndex(row=>!row.done), set = b.sets[s];
    const last = referenceSet(Logic.lastOccurrence(b.exId), b, s);
    const advice = Logic.progression(b.exId);
    const type = {normal:'Normale',warm:'Échauffement',drop:'Dégressive',fail:'Échec',amrap:'Max de répétitions'};
    const field = (f,label,fallback) => {
      const key = dir => `<button type="button" class="adjust" data-action="adjust" data-dir="${dir}" aria-label="${dir<0?'Diminuer':'Augmenter'} · ${label}">${dir<0?'−':'+'}</button>`;
      return `<div class="step ${f}">${key(-1)}<label style="--digits:${String(set[f]||fallback).length}">
        <input style="--chars:${String(set[f]??'').length}" aria-label="${label}" inputmode="${f==='weight'?'decimal':'numeric'}" data-b="${i}" data-s="${s}" data-f="${f}" placeholder="${esc(fallback)}" value="${esc(String(set[f]??'').replace('.',','))}">
        ${f==='weight'?'<i aria-hidden="true"></i><span>kg</span>':''}</label>${key(1)}</div>`;
    };
    const customArt = ex.id==='inclineDbPress' && !ex.illu && ex.name===DATA.BASE_EXERCISES.find(e=>e.id===ex.id)?.name;
    return `<li class="ex-card solo" data-exercise="${i}">
      <div class="eq-scene">
        <div><h2>${esc(ex.name)}</h2><b class="target">${b.sets.filter(v=>v.type!=='warm').length} × ${ex.repMin} à ${ex.repMax}${ex.perLeg?' / jambe':''}</b>
        <p class="muted">${esc(ex.musclePrimary)} · ${esc(ex.equipment)}</p>
        ${last?`<small>Dernière fois</small><br><b>${esc(last.weight??'—')} kg × ${esc(last.reps??'—')}</b>`:''}</div>
        <button class="illu-btn" data-action="illu-zoom" data-id="${esc(ex.id)}" aria-label="Voir le mouvement · ${esc(ex.name)}">${customArt?'<img src="assets/athlete.webp" alt="">':ILLU.forEx(ex)}</button>
      </div>
      ${ex.elbowUnsafe||ex.elbowSensitive?`<div class="suggestion warn">${ex.elbowUnsafe?'À éviter · '+esc(ex.biomech||ex.name):'Coude sensible · contrôle la trajectoire.'}</div>`:''}
      ${advice?`<div class="eq-hint">${esc(advice.label)}</div>`:''}
      ${b.note?`<p>${esc(b.note)}</p>`:''}
      <div class="eq-console">
        <div class="between"><b>Série ${s+1} sur ${b.sets.length}</b><button class="btn sm" data-action="cycle-type" data-b="${i}" data-s="${s}">${type[set.type]||type.normal} ↻</button></div>
        ${field('weight','Charge en kg',String(last?.weight??'—').replace('.',','))}
        <div class="eq-pair"><div>Répétitions${field('reps','Répétitions',ex.repMin)}</div><div>RIR${field('rir','Répétitions en réserve','—')}</div></div>
      </div>
      <button class="btn primary block eq-confirm" data-action="toggle-set" data-b="${i}" data-s="${s}">Valider la série</button>
    </li>`;
  }

  function adjust(el) {
    const field = el.parentElement.querySelector('input'), f=field.dataset.f;
    const ex = S().ex(S().draft.blocks[+field.dataset.b].exId);
    const step = f==='weight' ? Math.abs(Number(S().settings.increments[ex.equipment]))||1 : 1;
    const dir=Number(el.dataset.dir), current=num(field.value)??num(field.placeholder)??0;
    const value=Math.max(f==='reps'?1:0, Math.round((current+dir*step)*1000)/1000);
    field.value=String(value).replace('.',',');
    field.dispatchEvent(new Event('input',{bubbles:true}));
    if (!reducedMotion() && f==='weight') field.parentElement.querySelector('i').animate([{rotate:'0deg'},{rotate:dir*15+'deg'},{rotate:'0deg'}],{duration:180,easing:'cubic-bezier(.2,.9,.3,1.12)'});
  }

  function viewSession() {
    const d = S().draft;
    if (!d) return `<div class="empty"><div class="big">Aucune séance en cours</div><button class="btn primary" data-nav="home">Retour à l’accueil</button></div>`;
    const index = activeIndex(d), solo = !listMode && index>=0;
    const cards = solo ? focusCard(d.blocks[index], index) : d.blocks.map((b, i) => sessionCard(b, i, d.blocks.length)).join('');
    const doneCount = d.blocks.filter(b => b.sets.length && b.sets.every(s => s.done)).length;
    const setsTotal = d.blocks.reduce((a, b) => a + b.sets.length, 0), setsDone = d.blocks.reduce((a, b) => a + b.sets.filter(s => s.done).length, 0);
    return `
      <header class="eq-top"><h1>Séance en cours</h1>
        <button ${index<0?'hidden':''} data-action="show-list" aria-label="${solo?'Liste complète':'Exercice en cours'}">${solo?glyph('M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12'):'Retour'}</button>
      </header>
      <div class="eq-progress"><div class="between"><h2>${esc(d.name)}</h2><span>${setsDone} sur ${setsTotal} séries</span>
      <b id="elapsed" data-start="${esc(d.startedAt)}">${fmtElapsed(d.startedAt)}</b></div>
      <div class="eq-bar"><i id="sess-fill" data-frac="${setsTotal?setsDone/setsTotal:0}"></i></div></div>
      <ol class="ex-list">${cards}</ol>
      ${tplWhy({ id: d.templateId, blocks: d.blocks, note: d.note })}
      ${d.dropped?.length?`<div class="banner info">Séance recomposée · Exercices retirés · ${esc(d.dropped.join(', '))}</div>`:''}
      ${!solo?finisherCard(d):''}
      <button class="btn primary block finish-bar" data-action="finish">Terminer la séance · ${doneCount}/${d.blocks.length} exos</button>
      <button class="btn ghost block" data-action="abort">Quitter</button>
    `;
  }

  function referenceSet(last, block, index) {
    if (!last || block.sets[index].type === 'warm') return null;
    const position = block.sets.slice(0, index).filter(s => s.type !== 'warm').length;
    return last.entry.sets[position];
  }

  function sessionCard(b, i, nBlocks) {
    const ex = S().ex(b.exId);
    if (!ex) return '';
    const last = Logic.lastOccurrence(b.exId);
    const prog = Logic.progression(b.exId);
    const stag = Logic.stagnation(b.exId);
    const done = b.sets.length && b.sets.every(s => s.done);
    const target = ex.perLeg ? `${b.sets.length}×${ex.repMin}${ex.repMax !== ex.repMin ? '-' + ex.repMax : ''}/jambe` : `${b.sets.length}×${ex.repMin}${ex.repMax !== ex.repMin ? '-' + ex.repMax : ''}`;

    let wn = 0;
    const pair = b.pair && S().draft.blocks.find(x => x !== b && x.pair === b.pair);
    const glyphs = { warm: 'W', drop: 'D', fail: 'E', amrap: 'A' };
    const nextIndex = b.sets.findIndex(s => !s.done);
    const setRows = b.sets.map((st, si) => {
      const prev = referenceSet(last, b, si);
      const logged = st.done;
      const type = st.type || 'normal';
      const glyph = type === 'normal' ? String(++wn) : glyphs[type];
      return `<div class="set-row ${logged ? 'logged' : si === nextIndex ? 'next-set' : ''} ${type === 'warm' ? 'is-warm' : ''}">
        <button class="sidx type-${type}" data-action="cycle-type" data-b="${i}" data-s="${si}" aria-label="Type de série ${si + 1} — touche pour changer">${glyph}</button>
        <input class="num" inputmode="decimal" data-b="${i}" data-s="${si}" data-f="weight" value="${st.weight ?? ''}" placeholder="${prev ? prev.weight : 'kg'}" aria-label="Poids série ${si + 1}">
        <input class="num" inputmode="numeric" data-b="${i}" data-s="${si}" data-f="reps" value="${st.reps ?? ''}" placeholder="${prev ? prev.reps : ex.repMin}" aria-label="Reps série ${si + 1}">
        <input class="num" inputmode="numeric" data-b="${i}" data-s="${si}" data-f="rir" value="${st.rir ?? ''}" placeholder="RIR" aria-label="RIR série ${si + 1}">
        <button class="set-check ${logged ? 'on' : ''}" data-action="toggle-set" data-b="${i}" data-s="${si}" aria-pressed="${logged}" aria-label="${logged?'Annuler la validation de la série':'Valider la série'} ${si + 1}">${logged?'✓':''}</button>
      </div>`;
    }).join('');

    return `<li class="ex-card ${done ? 'done' : ''}">
      <span class="ord">${i + 1}</span>${done?'':`<button class="btn sm" data-action="focus-ex" data-b="${i}">Saisir cet exercice</button>`}
      <div class="ex-head">
        <button class="illu-btn" data-action="illu-zoom" data-id="${esc(ex.id)}" aria-label="Voir le mouvement : ${esc(ex.name)}">${ILLU.forEx(ex)}</button>
        <div class="grow0">
          <div class="between"><div class="ex-title">${esc(ex.name)}</div>
            <div class="row gap4 noshrink">${ex.elbowUnsafe ? '<span class="avoid-flag">à éviter</span>' : ''}
              <button class="mv" data-action="move-ex" data-b="${i}" data-dir="-1" aria-label="Monter l’exercice" ${i === 0 ? 'disabled' : ''}>▲</button>
              <button class="mv" data-action="move-ex" data-b="${i}" data-dir="1" aria-label="Descendre l’exercice" ${i === nBlocks - 1 ? 'disabled' : ''}>▼</button>
            </div></div>
          <div class="ex-meta">${esc(ex.musclePrimary)} · ${esc(ex.equipment)}${b.substitutedFrom ? ' · remplacé' : ''}${pair ? ' · En paire avec ' + esc(S().ex(pair.exId)?.name) : ''}</div>
          <div class="ex-target num">Cible ${target}</div>
          ${b.note ? `<div class="ex-note-line">✎ ${esc(b.note)}</div>` : ''}
        </div>
      </div>
      <div class="pips" data-pips="${i}">${b.sets.map(st => `<i class="${st.done ? 'on' : ''}"></i>`).join('')}<span class="cnt">${b.sets.filter(st => st.done).length}/${b.sets.length}</span></div>
      <div class="set-row"><span class="colhead">série</span><span class="colhead">kg</span><span class="colhead">reps</span><span class="colhead">rir</span><span></span></div>
      ${setRows}
      ${i === 0 ? '<div class="type-hint">Touche le numéro d’une série pour la marquer échauffement · drop · échec · AMRAP.</div>' : ''}
      ${deltaLine(b, last)}
      ${prog ? `<div class="suggestion">${esc(prog.label)}</div>` : ''}
      ${stag ? `<div class="suggestion warn">${esc(stag.label)}</div>` : ''}
      <div class="ex-actions">
        <button class="btn sm ghost" data-action="warmup" data-b="${i}">+ échauffement</button>
        <button class="btn sm ghost" data-action="add-set" data-b="${i}">+ série</button>
        <button class="btn sm ghost" data-action="del-set" data-b="${i}">− série</button>
        ${ex.equipment === 'barre' ? `<button class="btn sm ghost" data-action="plates" data-b="${i}">Plaques</button>` : ''}
        <button class="btn sm ghost" data-action="superset" data-b="${i}" aria-pressed="${!!pair}" ${!pair && i === nBlocks - 1 ? 'disabled' : ''}>${pair ? 'Dissocier' : 'Lier au suivant'}</button>
        <button class="btn sm ghost" data-action="ex-note" data-b="${i}">Note${b.note ? ' •' : ''}</button>
        <button class="btn sm steel" data-action="substitute" data-b="${i}">Machine prise</button>
      </div>
    </li>`;
  }

  function deltaLine(b, last) {
    if (!last) return '<div class="delta flat">Première fois sur cet exercice — on pose la référence.</div>';
    const curBest = Math.max(...b.sets.map(s => (s.done && s.type !== 'warm') ? (s.weight || 0) * (s.reps || 0) : 0), 0);
    const prevBest = Math.max(...last.entry.sets.map(s => s.type === 'warm' ? 0 : (s.weight || 0) * (s.reps || 0)), 0);
    if (!curBest) {
      const t = last.entry.sets.find(s => s.weight) || last.entry.sets[0];
      return `<div class="delta flat">Dernière fois · ${t ? `${t.weight ?? '—'} kg × ${t.reps ?? '—'}` : '—'}</div>`;
    }
    const diff = curBest - prevBest;
    const cls = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
    const sign = diff > 0 ? '▲' : diff < 0 ? '▼' : '=';
    return `<div class="delta ${cls}">${sign} ${diff > 0 ? '+' : ''}${diff} vs dernière (volume meilleure série)</div>`;
  }

  function finisherCard(d) {
    const c = d.cardio;
    return `<div class="card pad mt14">
      <div class="between"><div class="eyebrow">Finisher cardio</div>
        <button class="set-check ${c.done ? 'on' : ''}" data-action="toggle-cardio" aria-label="Cardio fait" >✓</button></div>
      <div class="ex-meta mt6 mb12">Marche inclinée · faible impact, préserve la récupération</div>
      <label class="field"><span>Durée · <b class="num" id="cardio-dur-val">${c.duration}</b> min</span>
        <input type="range" min="20" max="30" step="1" value="${c.duration}" data-action="cardio-dur"></label>
      <div class="row mt12">
        <label class="field grow"><span>Inclinaison %</span><input class="num" inputmode="decimal" value="${c.incline}" data-action="cardio-incline"></label>
        <label class="field grow"><span>Vitesse km/h</span><input class="num" inputmode="decimal" value="${c.speed}" data-action="cardio-speed"></label>
      </div>
    </div>`;
  }

  // =====================================================================
  //  VOLUME hebdomadaire — carte musculaire + barres
  // =====================================================================
  const zoneFill = (z) => z === 'over' ? 'var(--danger)' : z === 'high' ? 'var(--amber)' : z === 'ok' ? 'var(--signal)' : z === 'building' ? 'var(--steel)' : 'transparent';
  // Corps schématiques (face + dos), chaque groupe teinté par sa zone de volume.
  let selectedMuscle = null;
  // Tracés sur la planche anatomique (face et dos) normalisée sur 100 unités.
  function bodyMapSVG(rows, highlight=selectedMuscle) {
    const volumes=Object.fromEntries(rows.map(r=>[r.muscle,r.sets]));
    const zmap=Object.fromEntries(rows.map(r=>[r.muscle,r.zone]));
    const shapes={
      'Pectoraux':'M16 19Q20 16 24 17L24 25Q18 27 16 22Z',
      'Épaules':'M12 21Q11 16 18 15L19 17L15 22Z',
      'Biceps':'M12 22L15 22Q16 28 11 31L9 30Z',
      'Abdos':'M19 26L24 26V43L21 40Z',
      'Quadriceps':'M15 57L23 57L22 70L18 73Q14 65 15 57',
      'Dos':'M73 13L75 13V40L68 32L65 23L72 18L68 16Z',
      'Triceps':'M63 21L66 24L63 32L60 30Z',
      'Fessiers':'M67 43L74 43V53Q64 55 67 43',
      'Ischios':'M66 57H73L72 70L68 72Z',
      'Mollets':'M68 74L72 74Q73 83 69 89Q65 78 68 74'
    };
    return `<span class="eq-body"><img src="assets/body.webp" alt=""><svg viewBox="0 0 100 100" role="img" aria-label="Volume musculaire, face et dos. Détail par muscle dans la liste.">
      ${Object.entries(shapes).map(([name,d],i)=>`<g data-muscle="${name}" transform="translate(${i<5?4:-3.5} 0)" class="${highlight===name?'selected':''}" fill="${zoneFill(zmap[name]||'low')}" data-sets="${volumes[name]||0}"><path d="${d}"/><path d="${d}" transform="translate(${i<5?49:150} 0) scale(-1 1)"/></g>`).join('')}
    </svg></span>`;
  }

  function twoMeasurements([a,b]) {
    const dy=Math.sign(b.value-a.value)*36;
    const line=`M9 ${56+dy} L331 ${56-dy}`;
    return `<svg class="spark endpoints" viewBox="0 0 340 112" aria-hidden="true">
      <defs><linearGradient id="endpointFill" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      <path d="${line} V112 H9 Z" fill="url(#endpointFill)"/>
      <path d="${line}" stroke="currentColor" stroke-width="3" stroke-dasharray="6 4"/>
      <circle cx="9" cy="${56+dy}" r="6" fill="currentColor"/><circle cx="331" cy="${56-dy}" r="6" fill="currentColor"/></svg>`;
  }

  function progressLead(exs,bs) {
    const recent=exs[0], series=recent?Logic.e1rmSeries(recent.id):[];
    const rows=Logic.weeklyVolume();
    const top=rows.find(r=>r.muscle===selectedMuscle)||rows.reduce((a,b)=>a.sets>=b.sets?a:b);
    const weights=bs.series, rate=Energy.trend(56)?.perWeek;
    const days=series.length>1 ? Math.round((new Date(series.at(-1).date)-new Date(series[0].date))/86400000) : 0;
    const span=days>=7 && days%7===0 ? days/7+' semaine'+(days>7?'s':'') : days+' jour'+(days>1?'s':'');
    return `<section class="eq-lead">
      ${series.length?`<button class="eq-chart" data-action="ex-progress" data-id="${esc(recent.id)}">
        <small>Force estimée · 1RM</small><h3>${esc(recent.ex.name)}</h3>
        <div class="between"><strong>${fmt1(series.at(-1).value)} kg</strong>${days?'<small>en '+span+'</small>':''}</div>
        ${series.length===1 ? `<small>Première mesure · ${fmtDate(series[0].date)}</small>` : `
        ${series.length===2 ? twoMeasurements(series) : sparkSVG(series.map(x=>x.value),320,94,undefined,series.map(x=>x.date))}
        <div class="between">${[series[0],series.at(-1)].map(p=>`<small>${fmt1(p.value)} kg · ${fmtDate(p.date)}</small>`).join('')}</div>`}</button>`:'<p class="muted">La force estimée apparaîtra après ta première séance enregistrée.</p>'}
      <button class="eq-summary" data-nav="volume"><h3>Volume de la semaine　›</h3><div class="row">
      ${bodyMapSVG(rows,top.muscle)}
      <div class="grow0"><b>${esc(top.muscle)}</b><h2>${top.sets} série${top.sets===1?'':'s'}</h2><small>Zone visée 12 à 20</small>
      <div class="eq-range"><i style="left:${Math.min(100,top.sets/26*100)}%"></i></div></div></div></button>
      ${weights.length?`<div class="between"><div><small>Poids</small><h2>${fmt1(weights.at(-1))} kg</h2></div>${Number.isFinite(rate)?`<b class="rate">${rate>0?'+':''}${String(Math.round(rate*100)/100).replace('.',',')} kg par semaine</b>`:''}</div>`:''}</section>`;
  }

  function viewVolume() {
    const rows = Logic.weeklyVolume();
    const max = 26;
    const zoneLabel = { low: 'sous la cible', building: 'en construction', ok: 'zone réaliste', high: 'haut de fourchette', over: 'rendement décroissant' };
    return `
    <h1 class="mb4">Volume de la semaine</h1>
    <p class="muted lead">Séries directes uniquement. Chaque série compte pour le muscle principal. Les muscles qui assistent le mouvement ne sont pas comptés.</p>
    <div class="card pad mb14">
      <div class="musclemap">${bodyMapSVG(rows)}</div>
      <div class="volume-cursor" hidden><b aria-live="polite"></b><div class="eq-range"><i></i></div></div>
      <div class="bm-legend">
        <span><i class="z-building"></i>en construction</span>
        <span><i class="z-ok"></i>réaliste</span>
        <span><i class="z-high"></i>haut</span>
        <span><i class="z-over"></i>rendement ↓</span>
      </div>
    </div>
    <div class="card pad">
      ${rows.map(r => {
        const pct = Math.min(100, r.sets / max * 100);
        const zStart = 12 / max * 100, zEnd = 18 / max * 100;
        return `<button class="vol-row" data-action="muscle" data-id="${esc(r.muscle)}" aria-pressed="${selectedMuscle===r.muscle}">
          <div class="name">${esc(r.muscle)}</div>
          <div class="vol-bar"><span class="zone" style="left:${zStart}%;width:${zEnd - zStart}%"></span><span class="fill ${r.zone}" style="width:${pct}%"></span></div>
          <div class="count">${r.sets}</div>
        </button>
        <div class="vol-zone">${zoneLabel[r.zone]}</div>`;
      }).join('')}
    </div>
    <p class="muted foot">La bande 12–18 est un repère indicatif. Ajuste le volume à ta progression et à ta récupération.</p>`;
  }

  // =====================================================================
  //  BIBLIOTHÈQUE — CRUD complet
  // =====================================================================
  let libFilter = '';
  let libTab = 'prog'; // 'prog' | 'seances' | 'exos'
  function viewTrain() {
    return `
    <div class="seg2 mb14" data-seg="lib" data-i="${['prog', 'seances', 'exos'].indexOf(libTab)}">
      <button class="seg-btn ${libTab === 'prog' ? 'on' : ''}" data-action="lib-tab" data-tab="prog">Mon programme</button>
      <button class="seg-btn ${libTab === 'seances' ? 'on' : ''}" data-action="lib-tab" data-tab="seances">Séances</button>
      <button class="seg-btn ${libTab === 'exos' ? 'on' : ''}" data-action="lib-tab" data-tab="exos">Exercices</button>
    </div>
    ${libTab === 'prog' ? trainPrograms() : libTab === 'seances' ? libSeances() : libExercises()}`;
  }

  // Segment « Mon programme » : programme actif + bibliothèque de programmes + édition.
  function trainPrograms() {
    const s = S().settings; const active = Store.activeProgram();
    const sessions = Store.currentOrder() || [];
    return `
    <div class="card pad active-prog">
      <svg class="contours" aria-hidden="true" viewBox="0 0 220 140">
        ${Array.from({length:12},(_,i)=>`<path d="M0 148C84 135 38 68 122 67S155 4 238 2" transform="translate(${i*5-24} ${i*4-22})"/>`).join('')}
      </svg>
      <div class="eyebrow">Programme actif</div>
      <div class="name">${esc(active.name)}</div>
      <div class="eq-codes">${sessions.map(t=>`<span>${esc(t.code||t.name)}</span>`).join('')}</div><div class="sub">${esc(active.days)} · ${sessions.length} séances</div>
      <div class="row mt14 gap8">
        <button class="btn sm" data-action="prog-detail" data-id="${esc(active.id)}">Le pourquoi</button>
        <button class="btn sm solid" data-nav="program">Éditer mes séances</button>
      </div>
    </div>

    <div class="eyebrow h-sec">Changer de programme</div>
    <div class="stack">
      ${Store.allPrograms().map(pr => { const on = s.programId === pr.id; return `<div class="prog-pick ${on ? 'on' : ''}">
        <button data-action="set-program" data-id="${pr.id}">
          <div class="between"><b>${esc(pr.name)}</b>${on ? '<span class="chip ok fs10">Actif</span>' : `<span class="badge-eq">${esc(pr.days)}</span>`}</div>
          <div class="ex-meta mt3">${esc(pr.mode)}</div>
          <div class="ex-meta mt4">${esc(pr.desc)}${pr.custom ? ` · <b>${(S().programs[pr.id] || []).length} séance(s)</b>` : ''}</div>
        </button>
        <div class="row mt10 gap6">
          <button class="btn ghost sm" data-action="prog-detail" data-id="${pr.id}">Le pourquoi</button>
          ${pr.custom ? `<button class="btn ghost sm" data-action="prog-edit" data-id="${pr.id}">Éditer</button>
          <button class="btn ghost sm danger" data-action="prog-delete" data-id="${pr.id}">Supprimer</button>` : ''}
        </div>
      </div>`; }).join('')}
      <button class="btn block" data-action="prog-create">+ Créer mon programme</button>
    </div>
    <p class="muted foot">Changer de programme n’efface rien : ton historique reste continu et la rotation repart proprement.</p>`;
  }

  let exploring = false, category = '', query = '', limit = 24;
  const normalizeMove = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-’']/g, ' ');
  const moves = [...REP_MOVES.values()];
  const searchText = new Map(moves.map(m => {
    const aliases = DATA.BASE_EXERCISES.filter(ex => REP_AUTO[ex.id] === m.id).map(ex => ex.name);
    const fr = [['bench press','développé couché'],['deadlift','soulevé de terre'],['pull up','traction'],['push up','pompes'],['row','rowing tirage'],['lunge','fentes'],['raise','élévation'],['fly','écarté'],['press','développé'],['plank','gainage planche'],['lateral','latérale'],['câble','poulie'],['sans matériel','poids du corps']];
    const text = normalizeMove([m.name,m.id,m.equipment,m.muscles,m.category,...aliases].join(' '));
    return [m.id, text + ' ' + normalizeMove(fr.filter(([word]) => text.includes(normalizeMove(word))).map(pair => pair[1]).join(' '))];
  }));
  function moveResults() {
    const terms = normalizeMove(query).trim().split(/\s+/);
    const matches = moves.filter(m => (!category || category === m.category) && terms.every(t => searchText.get(m.id).includes(t)));
    return `<p class="muted fs13" role="status">${matches.length ? matches.length + ' mouvement' + (matches.length > 1 ? 's' : '') : 'Aucun résultat. Essaie un muscle ou enlève le filtre.'}</p>
      <div class="rep-grid">${matches.slice(0,limit).map(m => `<button data-action="move-info" data-id="${m.id}">${ILLU.repHTML(m,false,true)}<strong>${esc(m.name)}</strong><span class="ex-meta">${esc(m.muscles)} · ${esc(m.equipment)}</span></button>`).join('')}</div>
      ${matches.length > limit ? '<button class="btn block mt12" data-action="move-more">Afficher la suite</button>' : ''}`;
  }
  let downloading = false, downloadText = 'Télécharger les images hors ligne · 20 Mo';
  async function downloadMoves() {
    if (downloading) return;
    if (!navigator.serviceWorker?.controller) return toast('Recharge en ligne pour activer le mode hors ligne.');
    downloading = true;
    const update = text => {
      downloadText = text;
      const btn = document.querySelector('[data-action="move-download"]');
      if (btn) { btn.textContent = text; btn.disabled = downloading; }
    };
    const paths = moves.flatMap(m => (m.single ? ['main'] : ['start','peak']).map(p => 'illu/repdb/' + m.id + '-' + p + '.webp'));
    try {
      for (let i=0; i<paths.length; i+=8) {
        update('Téléchargement · ' + Math.floor(100*i/paths.length) + ' %');
        await Promise.all(paths.slice(i,i+8).map(async path => {
          const res = await fetch(path);
          if (!res.ok) throw Error(path);
          await res.arrayBuffer();
        }));
      }
      const cache = await caches.open('chrono-v' + window.APP_VERSION);
      const cached = new Set((await cache.keys()).map(req => req.url));
      if (!paths.every(p=>cached.has(new URL(p,document.baseURI).href))) throw Error('cache');
      downloading = false;
      update('Images disponibles hors ligne · Vérifier');
      refreshMoves();
    } catch {
      downloading = false;
      update('Téléchargement incomplet · Reprendre');
    }
  }
  function refreshMoves() {
    const results = document.getElementById('move-results');
    if (results) results.innerHTML = moveResults();
  }
  function movementInfo(m) {
    const existing = S().exercises.find(e => e.custom && ILLU.repFor(e) === m) || S().exercises.find(e => ILLU.repFor(e) === m);
    openSheet(`<div class="grab"></div><div class="eyebrow">${esc(m.category)}</div>
      <h2>${esc(m.name)}</h2><p>${esc(m.muscles)} · ${esc(m.equipment)}</p>
      <div class="zoom-stage">${ILLU.repHTML(m,true)}</div>
      ${m.id === 'cable-lateral-raise' ? '<p>Câble devant le corps. Le programme utilise la variante derrière le corps.</p>' : ''}
      ${existing ? `<button class="btn block mt12" data-action="illu-zoom" data-id="${esc(existing.id)}">Voir dans mes exercices · ${esc(existing.name)}</button>` : ''}
      ${!m.reps ? '<p class="muted fs13">Fiche de référence. Le carnet de musculation suit des séries en répétitions.</p>' : !existing || !existing.custom ? `<button class="btn primary block mt12" data-action="move-add" data-id="${m.id}">${existing ? 'Créer une variante' : 'Ajouter à mes exercices'}</button>` : ''}`);
  }
  function libExercises() {
    const tabs = `<div class="library-head"><button class="btn sm grow ${exploring ? '' : 'steel'}" aria-pressed="${!exploring}" data-action="my-moves">Mes exercices</button>
      <button class="btn sm grow ${exploring ? 'steel' : ''}" aria-pressed="${exploring}" data-action="all-moves">Catalogue · ${moves.length}</button>
      <button class="new-move" data-action="new-exercise" aria-label="Nouvel exercice">${glyph('M5 12h14M12 5v14')}</button></div>`;
    if (exploring) return tabs + `<input type="search" aria-label="Rechercher un mouvement" placeholder="Nom, muscle ou matériel…" value="${esc(query)}" data-action="move-search" class="mb14">
      <select aria-label="Discipline" data-action="move-category"><option value="">Toutes les disciplines</option>${[...new Set(moves.map(m=>m.category))].sort().map(c=>`<option ${category===c?'selected':''}>${esc(c)}</option>`).join('')}</select>
      <button class="btn block sm mt12" data-action="move-download" ${downloading?'disabled':''}>${downloadText}</button>
      <div id="move-results">${moveResults()}</div>`;
    const q = normalizeMove(libFilter);
    const list = S().exercises
      .filter(e => e.musclePrimary !== 'Cardio')
      .filter(e => !q || normalizeMove(e.name + ' ' + e.musclePrimary + ' ' + e.equipment).includes(q))
      .sort((a, b) => (a.archived - b.archived) || a.musclePrimary.localeCompare(b.musclePrimary) || a.name.localeCompare(b.name));
    return tabs + `
    <input type="search" aria-label="Rechercher un exercice ou un muscle" placeholder="Rechercher un exercice ou un muscle…" value="${esc(libFilter)}" data-action="lib-search" class="mb14">
    <div class="card">
      ${list.map(e => `<div class="lib-item ${e.archived ? 'archived' : ''}">
        <button type="button" class="move-open" data-action="illu-zoom" data-id="${esc(e.id)}">${ILLU.forEx(e)}<span class="grow0">
          <span class="ex-title fs15">${esc(e.name)} ${e.elbowUnsafe ? '<span class="avoid-flag">à éviter</span>' : ''}</span>
          <span class="ex-meta"><span class="badge-eq">${esc(e.equipment)}</span> · ${esc(e.musclePrimary)} · ${e.repMin}-${e.repMax} reps${e.custom ? ' · custom' : ''}${e.archived ? ' · archivé' : ''}</span>
        </span></button>
        <button class="btn ghost sm" data-action="edit-exercise" data-id="${esc(e.id)}">Éditer</button>
      </div>`).join('')}
    </div>`;
  }

  const CODE_LABEL = { PUSH: 'Poussée (pecs · épaules · triceps)', PULL: 'Tirage (dos · biceps)', LEGS: 'Jambes', UPPER: 'Haut du corps', LOWER: 'Bas du corps', FULL: 'Full body', HAUT: 'Torse (pecs + dos)', BRAS: 'Épaules & bras' };
  function libSeances() {
    const prog = Store.activeProgram();
    const sessions = Store.currentOrder();
    const groups = {}; const order = [];
    sessions.forEach(t => { if (!groups[t.code]) { groups[t.code] = []; order.push(t.code); } groups[t.code].push(t); });
    return `
    <div class="card pad" style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:center">
      <div><div class="eyebrow">Programme actif</div><div class="ex-title fs15">${esc(prog.name)}</div><div class="ex-meta">${esc(prog.days)}</div></div>
      <button class="btn ghost sm" data-action="prog-detail" data-id="${prog.id}">Le pourquoi</button>
    </div>
    ${order.map(code => `<div class="eyebrow h-sec">${esc(CODE_LABEL[code] || code)}</div>
      <div class="card">${groups[code].map(t => `<div class="lib-item prog-row" data-action="preview-session" data-id="${esc(t.id)}">
        ${ILLU.forEx(t.blocks[0] && S().ex(t.blocks[0].exId) || { pattern: 'isolation' })}
        <div class="grow0"><div class="ex-title fs15">${esc(t.name)}</div><div class="ex-meta">${esc(t.focus)} · ${t.blocks.length} exos · ~${Logic.estimateMinutes(t.blocks)} min</div></div>
        <span class="badge-eq">Aperçu ▸</span></div>`).join('')}</div>`).join('')}
    <p class="muted foot">Touche une séance pour la prévisualiser en entier, puis la lancer directement. Pour changer de programme : segment « Mon programme ».</p>`;
  }

  function openSessionPreview(id) {
    const t = Store.templateById(id); if (!t) return;
    const isActive = Store.currentOrder().some(x => x.id === id);
    const rows = t.blocks.map((b, i) => {
      const ex = S().ex(b.exId); if (!ex) return '';
      const rng = `${ex.repMin}${ex.repMax !== ex.repMin ? '-' + ex.repMax : ''}`;
      const target = ex.perLeg ? `${b.sets}×${rng}/j` : `${b.sets}×${rng}`;
      return `<div class="lib-item"><span class="prev-ord num">${i + 1}</span>${ILLU.forEx(ex)}
        <div class="grow0"><div class="ex-title fs14">${esc(ex.name)}${ex.elbowUnsafe ? ' <span class="avoid-flag">à éviter</span>' : ''}</div><div class="ex-meta">${esc(ex.musclePrimary)} · ${esc(ex.equipment)}</div></div>
        <div class="ex-target num">${target}</div></div>`;
    }).join('');
    openSheet(`<div class="grab"></div>
      <div class="eyebrow">${esc(CODE_LABEL[t.code] || t.code)}</div>
      <h2 class="mt2 mb4">${esc(t.name)}</h2>
      <div class="ex-meta">${esc(t.focus)} · ~${Logic.estimateMinutes(t.blocks)} min · ${t.blocks.length} exercices</div>
      <div class="mt12">${tplWhy(t, true)}</div>
      <div class="card mt12">${rows}</div>
      ${isActive ? `<button class="btn primary block mt14" data-action="do-session" data-id="${esc(id)}">Mettre cette séance à aujourd’hui</button>` : '<p class="muted" style="font-size:13px;text-align:center;margin-top:12px">Aperçu — active ce programme dans « Mon programme » pour la faire.</p>'}`);
  }

  // Choix d'illustration : automatique, schéma maison, ou n'importe quelle image de la
  // bibliothèque (titres Everkinetic en anglais, groupés par muscle).
  function illuOptions(ex) {
    const L = ILLU.lib, cur = ex.illu || '';
    const autoMove = ILLU.repFor({id:ex.id});
    const auto = autoMove ? 'Automatique · ' + esc(autoMove.name) : L.MAP[ex.id] ? `Automatique · ${esc(L.EK[L.MAP[ex.id][0]][0])}` : 'Automatique (schéma maison)';
    const groups = {};
    Object.entries(L.EK).forEach(([id, e]) => { (groups[e[1]] = groups[e[1]] || []).push([id, e[0]]); });
    return `<option value="" ${cur === '' ? 'selected' : ''}>${auto}</option><option value="none" ${cur === 'none' ? 'selected' : ''}>Schéma maison</option>` +
      [...new Set(moves.map(m=>m.category))].sort().map(c => `<optgroup label="RepDB · ${esc(c)}">${moves.filter(m=>m.category===c).map(m => `<option value="repdb:${m.id}" ${cur === 'repdb:'+m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>`).join('') +
      Object.keys(groups).sort().map(g => `<optgroup label="${esc(g)}">${groups[g].sort((a, b) => a[1].localeCompare(b[1])).map(([id, t]) => `<option value="${id}" ${cur === id ? 'selected' : ''}>${esc(t)}</option>`).join('')}</optgroup>`).join('');
  }

  // =====================================================================
  //  SCIENCE — le « pourquoi » des exercices, des séances et des programmes
  // =====================================================================
  const SC = () => window.SCIENCE;
  function refList(keys) {
    const items = (keys || []).map(k => SC().REFS[k]).filter(Boolean);
    return items.length ? `<ul class="refs">${items.map(r => `<li><a href="${r[2]}" target="_blank" rel="noopener">${esc(r[0])}</a> : ${esc(r[1])}</li>`).join('')}</ul>` : '';
  }
  function exScience(ex) {
    const sc = SC().EX[ex.id];
    if (!sc || ex.custom) return ex.biomech ? `<p class="fs14 mt12">${esc(ex.biomech)}</p>` : '';
    const [lvl, txt, ...refs] = sc.ev;
    return `<div class="sci mt12">
      <div class="sci-k">Muscles</div><p>${esc(sc.m)}</p>
      <div class="sci-k">Pourquoi ce mouvement les cible</div><p>${esc(sc.how)}</p>
      <div class="sci-k">Tension maximale</div><p>${esc(SC().LEN_TXT[sc.len])}</p>
      <div class="sci-k">Ce que disent les études <span class="lvl lvl-${lvl === 'modéré' ? 'mod' : lvl}">${SC().LEVEL[lvl]}</span></div><p>${esc(txt)}</p>
      ${refList(refs)}</div>`;
  }
  // La logique rédigée ne vaut que pour la séance d'origine : si l'utilisateur l'a modifiée, on ne garde que les règles.
  function originalTpl(id) { for (const pr of DATA.PROGRAMS) { const t = pr.sessions.find(x => x.id === id); if (t) return t; } return null; }
  function tplLogic(t) {
    const o = originalTpl(t.id);
    const same = o && o.blocks.map(b => b[0]).join(',') === t.blocks.map(b => b.exId).join(',');
    return same ? (SC().TPL[t.id] || t.note || '') : '';
  }
  function tplWhy(t, open) {
    const logic = tplLogic(t);
    const reasons = SC().steps(t.blocks, id => S().ex(id));
    const lis = t.blocks.map((b, i) => { const ex = S().ex(b.exId); return ex && reasons[i] ? `<li><b>${esc(ex.name)}</b><span>${esc(reasons[i])}</span></li>` : ''; }).join('');
    return `<details class="why"${open ? ' open' : ''}><summary>Pourquoi cet ordre ?</summary>
      ${logic ? `<p>${esc(logic)}</p>` : '<p>Séance personnalisée : voici la logique déduite de son contenu.</p>'}
      <ol class="why-steps">${lis}</ol>
      <p class="why-rule">Pour la croissance, l’ordre compte moins que le volume et la proximité de l’échec ; il pèse surtout sur la force du premier exercice. <button class="linkish" data-action="principles">Principes et sources</button></p></details>`;
  }
  function progWhy(pr) {
    const p = SC().PROG[pr.id];
    if (!p) return `<p class="muted fs13 mb12">${esc(pr.rationale || '')}</p>`;
    return `<p class="fs13 mt0">${esc(p.why)}</p>
      <div class="sci mb12"><div class="sci-k">Pour qui</div><p>${esc(p.who)}</p><div class="sci-k">Limites</div><p>${esc(p.limits)}</p>
      <details class="refs-d"><summary>Sources (${p.ev.length})</summary>${refList(p.ev)}</details></div>`;
  }
  function openPrinciples() {
    openSheet(`<div class="grab"></div><h2>Comprendre</h2>
      <p class="muted lead">Les principes derrière les programmes, avec leurs sources. Une étude isolée sur 20 personnes est un indice, pas une loi : chaque affirmation indique son niveau de preuve.</p>
      ${SC().PRINCIPLES.map(([t, txt, refs]) => `<div class="card pad mb8"><div class="ex-title fs14">${esc(t)}</div><p class="fs13 mt4 mb0">${esc(txt)}</p><details class="refs-d"><summary>Sources</summary>${refList(refs)}</details></div>`).join('')}
      <button class="btn primary block mt12" data-action="close-sheet">Fermer</button>`);
  }

  // Vue agrandie du mouvement (tap sur l'illustration en séance).
  function openIlluZoom(id) {
    const ex = S().ex(id); if (!ex) return;
    const move = ILLU.repFor(ex), ek = ILLU.ekIdFor(ex), m = ILLU.lib.MAP[ex.id];
    const approx = ek && !ex.illu && m && m[1] === 'med';
    openSheet(`<div class="grab"></div>
      <div class="eyebrow">${esc(ex.musclePrimary)} · ${esc(ex.equipment)}</div>
      <h2 class="mt2 mb12">${esc(ex.name)}</h2>
      <div class="zoom-stage">${ILLU.forEx(ex, true)}</div>
      ${move ? `<p class="muted fs12 mt8 center">RepDB · ${esc(move.name)}${move.id==='cable-lateral-raise' ? ' · câble devant le corps' : ''}</p>` : ek ? `<p class="muted fs12 mt8 center">${approx ? 'Variante proche : la prise ou le matériel peuvent différer de ton exercice. ' : ''}${ILLU.lib.EK[ek][4] ? 'Position de départ ↔ contraction.' : 'Position de contraction.'}</p>` : '<p class="muted fs12 mt8 center">Schéma indicatif du mouvement.</p>'}
      ${exScience(ex)}
      ${(ex.tips || []).length ? `<div class="sci-k mt12">Exécution</div><ul class="tips">${ex.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${ex.elbowSensitive ? '<div class="suggestion warn">Coude sensible : trajectoire contrôlée, pas de verrouillage forcé en extension.</div>' : ''}
      ${ek ? `<p class="muted fs11 mt16">Illustration : <b>${esc(ILLU.lib.EK[ek][0])}</b>, Everkinetic, CC BY-SA 4.0, adaptée (trait seul).</p>` : ''}
      <button class="btn block mt12" data-action="edit-exercise" data-id="${esc(ex.id)}">Changer l’illustration</button>`);
  }

  function exerciseForm(ex, move) {
    const patterns = [['push-h', 'Poussée horizontale'], ['push-v', 'Poussée verticale'], ['pull-h', 'Tirage horizontal'], ['pull-v', 'Tirage vertical'], ['hinge', 'Hinge (charnière)'], ['squat', 'Squat'], ['curl', 'Curl'], ['extension', 'Extension'], ['isolation', 'Isolation (autre)']];
    const equips = ['haltère', 'barre', 'câble', 'machine', 'poids du corps'];
    const isNew = !ex;
    ex = ex || { id: '', name: '', musclePrimary: 'Pectoraux', equipment: 'haltère', pattern: 'push-h', repMin: 8, repMax: 12, role: 'isolation', elbowSensitive: false, elbowUnsafe: false, tips: [], biomech: '', archived: false, custom: true, restSec: null };
    if (move) {
      const base = DATA.BASE_EXERCISES.find(e=>REP_AUTO[e.id]===move.id || (move.id==='barbell-curl' && e.id==='straightBarCurl'));
      const muscle = move.muscles.split(' · ').find(m=>DATA.MUSCLE_GROUPS.includes(m));
      const equipment = move.equipment === 'Sans matériel' ? 'poids du corps' : move.equipment.toLowerCase();
      Object.assign(ex, {name:move.name, illu:'repdb:'+move.id, musclePrimary:base?.musclePrimary || muscle || '',
        equipment:base?.equipment || equipment, pattern:base?.pattern || 'isolation', role:base?.role || (move.compound ? 'compound' : 'isolation'),
        elbowUnsafe:!!base?.elbowUnsafe, elbowSensitive:!!base?.elbowSensitive});
    }
    if (!equips.includes(ex.equipment)) equips.push(ex.equipment);
    return `<div class="grab"></div>
      <h2 class="mb4">${isNew ? 'Nouvel exercice' : 'Éditer l’exercice'}</h2>
      <p class="muted" style="font-size:13px;margin:0 0 16px">${move ? 'Vérifie le muscle, le matériel et les répétitions. Le carnet suit des séries en répétitions.' : isNew ? 'Choisis une illustration ou garde le schéma automatique.' : 'Tu peux modifier chaque champ, y compris sur un exercice de base.'}</p>
      <div class="row" style="align-items:center;margin-bottom:14px"><div id="form-illu" data-id="${esc(ex.id)}">${ILLU.forEx(ex)}</div><span class="muted fs12">Aperçu de l’illustration</span></div>
      <div class="stack">
        <label class="field"><span>Nom</span><input id="f-name" value="${esc(ex.name)}"></label>
        <div class="row">
          <label class="field grow"><span>Muscle principal</span><select id="f-muscle">${!ex.musclePrimary ? '<option value="">Choisir un groupe</option>' : ''}${DATA.MUSCLE_GROUPS.map(m => `<option ${m === ex.musclePrimary ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
          <label class="field grow"><span>Équipement</span><select id="f-equip">${equips.map(m => `<option ${m === ex.equipment ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
        </div>
        <label class="field"><span>Illustration</span><select id="f-illu">${illuOptions(ex)}</select></label>
        <label class="field"><span>Type de mouvement du schéma par défaut</span><select id="f-pattern" data-action="pattern-change">${patterns.map(([v, l]) => `<option value="${v}" ${v === ex.pattern ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="row">
          <label class="field grow"><span>Reps min</span><input class="num" inputmode="numeric" id="f-repmin" value="${ex.repMin}"></label>
          <label class="field grow"><span>Reps max</span><input class="num" inputmode="numeric" id="f-repmax" value="${ex.repMax}"></label>
          <label class="field grow"><span>Rôle</span><select id="f-role"><option value="compound" ${ex.role === 'compound' ? 'selected' : ''}>Compound</option><option value="isolation" ${ex.role === 'isolation' ? 'selected' : ''}>Isolation</option></select></label>
        </div>
        <label class="field"><span>Repos entre séries (s) — vide = réglage global</span><input class="num" inputmode="numeric" id="f-rest" value="${ex.restSec ?? ''}" placeholder="${(S().settings.restByRole[ex.role] || 120)}"></label>
        <label class="field"><span>Note biomécanique (courte)</span><textarea id="f-bio" rows="2">${esc(ex.biomech || '')}</textarea></label>
        <label class="field"><span>Tips d’exécution (une ligne chacun)</span><textarea id="f-tips" rows="3">${esc((ex.tips || []).join('\n'))}</textarea></label>
        <label class="row gap8"><input type="checkbox" id="f-elbow" class="w-auto" ${ex.elbowSensitive ? 'checked' : ''}><span class="fs13">Coude sensible (rappel mobilité pendant le repos)</span></label>
        <label class="row gap8"><input type="checkbox" id="f-unsafe" class="w-auto" ${ex.elbowUnsafe ? 'checked' : ''}><span class="fs13">Élongation contre-indiquée coude (marqué « à éviter »)</span></label>
      </div>
      <div class="row mt18">
        <button class="btn primary block" data-action="save-exercise" data-id="${esc(ex.id)}">${isNew ? 'Créer l’exercice' : 'Enregistrer'}</button>
      </div>
      ${!isNew ? `<button class="btn block ${ex.archived ? 'steel' : 'danger'} mt10" data-action="archive-exercise" data-id="${esc(ex.id)}">${ex.archived ? 'Réactiver l’exercice' : 'Archiver (garde l’historique lisible)'}</button>` : ''}`;
  }

  // =====================================================================
  //  PROGRÈS — courbes par exercice, régularité, records, historique
  // =====================================================================
  // Sparkline SVG (courbe + endpoint marqué), langage "relevé d'instrument".
  function sparkSVG(vals, w, h, color, dates) {
    color = color || 'var(--signal)';
    if (!vals || !vals.length) return '';
    const v = vals.slice(), times=dates?.map(x=>Date.parse(x)), span=times?.at(-1)-times?.[0];
    const min = Math.min(...v), max = Math.max(...v), rng = (max - min) || 1, n = v.length;
    const pts = v.map((val, i) => [4+(w-8)*(n===1?.5:span>0?(times[i]-times[0])/span:i/(n-1)), h - 4 - ((val - min) / rng) * (h - 8)]);
    const poly = pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const e = pts[pts.length - 1];
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none" aria-hidden="true">
      <polygon points="4,${h} ${poly} ${w-4},${h}" fill="${color}" opacity="${n>1?.09:0}"/><polyline points="${poly}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="3" fill="${color}"/></svg>`;
  }

  // Une baisse de poids n'est un progrès que si c'est l'objectif (sèche, recomposition) ;
  // en prise de masse c'est la hausse ; sans objectif connu, on reste neutre.
  function weightTrend(delta) {
    const goal = (S().settings.profile || {}).goal;
    if (!delta || !goal) return 'flat';
    const wantUp = goal === 'masse';
    return (delta > 0) === wantUp ? 'up' : 'down';
  }
  const lastWeight = () => { const w = (S().body || []).filter(e => e.weight != null).sort((a, b) => a.date.localeCompare(b.date)); return w.length ? w[w.length - 1].weight : null; };
  const lastWaist = () => { const w = (S().body || []).filter(e => e.measures && e.measures.taille != null).sort((a, b) => a.date.localeCompare(b.date)); return w.length ? w[w.length - 1].measures.taille : null; };
  const fmt1 = (v) => String(v).replace('.', ',');

  // Règle graduée façon lunette : bandes de classes + index vermillon à la valeur.
  // bands = [[de, à, classe]] ; l'index glisse depuis la gauche à l'entrée de vue.
  function scaleSVG(min, max, bands, value, ticks, labels) {
    const W = 300, x = (v) => ((Math.min(max, Math.max(min, v)) - min) / (max - min) * W).toFixed(1);
    let o = `<svg class="scale" viewBox="-6 -8 ${W + 12} 44" aria-hidden="true">`;
    for (const [a, b, c] of bands) o += `<rect class="sc-band ${c}" x="${x(a)}" y="6" width="${(x(b) - x(a)).toFixed(1)}" height="8"/>`;
    for (let v = min; v <= max + 1e-9; v += ticks) o += `<line class="sc-tk" x1="${x(v)}" y1="16" x2="${x(v)}" y2="20"/>`;
    for (const v of labels) o += `<text class="sc-lab" x="${x(v)}" y="32" text-anchor="middle">${fmt1(v)}</text>`;
    o += `<g class="sc-idx" style="--to:${x(value)}px"><line x1="0" y1="-2" x2="0" y2="22"/><circle cx="0" cy="-2" r="3"/></g></svg>`;
    return o;
  }

  function bodyComposition() {
    const p = S().settings.profile || {};
    const w = lastWeight();
    if (!(p.heightCm > 0)) {
      return `<div class="card pad mt12"><div class="between"><div><div class="eyebrow">IMC &amp; poids cible</div>
        <div class="ex-meta mt4">Renseigne ta taille dans ton profil pour les calculer.</div></div>
        <button class="btn sm steel" data-action="profile-open">Profil</button></div></div>`;
    }
    const b = Logic.bmi(w, p.heightCm);
    const wh = Logic.waistToHeight(lastWaist(), p.heightCm);
    const pr = Logic.targetProjection();
    const goal = p.goal;
    let tgt = '';
    if (pr.status === 'none') tgt = `<div class="ex-meta mt8">Aucun poids cible. <button class="linkish" data-action="profile-open">En fixer un</button></div>`;
    else if (pr.status === 'noweight') tgt = `<div class="ex-meta mt8">Cible ${fmt1(pr.target)} kg · ajoute une pesée pour mesurer l’écart.</div>`;
    else {
      const dist = `<span class="big-num sm">${pr.remaining > 0 ? '+' : ''}${fmt1(pr.remaining)}<span class="u"> kg</span></span>`;
      let line = '';
      if (pr.status === 'reached') line = 'Cible atteinte, à ±0,5 kg près.';
      else if (pr.status === 'insufficient') line = 'Projection disponible après au moins 3 pesées réparties sur 7 jours.';
      else if (pr.status === 'flat') line = `Poids stable sur ${pr.slope.spanDays} j : à ce rythme la cible ne se rapproche pas.`;
      else if (pr.status === 'wrongway') line = `Tendance ${pr.slope.perWeek > 0 ? '+' : ''}${fmt1(pr.slope.perWeek)} kg/sem : tu t’éloignes de la cible.`;
      else {
        const when = pr.weeks > 104 ? 'plus de 2 ans' : pr.date.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
        line = `Au rythme actuel (${pr.slope.perWeek > 0 ? '+' : ''}${fmt1(pr.slope.perWeek)} kg/sem), cible vers <b>${when}</b>.`;
        if (pr.remaining < 0 && pr.pace > 1) line += ` <span class="warn-ink">Perte rapide (${fmt1(+pr.pace.toFixed(1))} %/sem) : au-delà d’environ 1 %/sem, le risque de perdre du muscle augmente.</span>`;
      }
      tgt = `<div class="tgt mt12"><div class="between"><div class="eyebrow">Vers ${fmt1(pr.target)} kg</div>${dist}</div>
        <p class="fs13 mt6">${line}</p>
        <p class="muted fs11 mt4">Projection linéaire sur les pesées des 28 derniers jours. L’eau et le glycogène font bouger le poids de ±1 kg d’un jour à l’autre : c’est un ordre de grandeur, pas une date.</p></div>`;
    }
    return `<div class="card pad mt12">
      <div class="between"><div class="eyebrow">Indice de masse corporelle</div><button class="btn ghost sm" data-action="profile-open">Profil</button></div>
      ${b ? `<div class="row mt8" style="align-items:baseline;gap:10px"><span class="big-num">${fmt1(b.value)}</span><span class="chip ${b.k === 'normal' ? 'ok' : 'warn'}">${b.label}</span></div>
        ${scaleSVG(15, 40, [[15, 18.5, 'b-under'], [18.5, 25, 'b-ok'], [25, 30, 'b-over'], [30, 40, 'b-obese']], b.value, 1, [18.5, 25, 30])}
        <p class="muted fs12 mt6">L’IMC ne distingue pas muscle et gras : un pratiquant musclé est souvent classé « surpoids » avec peu de masse grasse.${wh ? ' Le tour de taille ci-dessous est plus parlant.' : ' Mesure ton tour de taille pour un indicateur plus fiable.'}</p>`
        : '<div class="ex-meta mt8">Ajoute une pesée pour calculer ton IMC.</div>'}
      ${wh ? `<hr class="divider"><div class="between"><div class="eyebrow">Tour de taille / taille</div><span class="chip ${wh.k === 'ok' ? 'ok' : wh.k === 'low' ? 'ghost' : 'warn'}">${wh.label}</span></div>
        <div class="big-num sm mt6">${fmt1(wh.value)}</div>
        ${scaleSVG(0.35, 0.7, [[0.35, 0.4, 'b-under'], [0.4, 0.5, 'b-ok'], [0.5, 0.6, 'b-over'], [0.6, 0.7, 'b-obese']], wh.value, 0.05, [0.4, 0.5, 0.6])}
        <p class="muted fs12 mt6">Repère NICE : sous 0,5, pas de risque accru lié à la graisse abdominale. Valable aussi chez les personnes très musclées.</p>` : ''}
      ${goal ? '' : '<p class="fs12 mt8 warn-ink">Aucun objectif défini : la tendance du poids reste neutre. Choisis-le dans ton profil.</p>'}
      ${tgt}
    </div>`;
  }

  function openProfileSheet() {
    const p = S().settings.profile || {};
    const goals = [['masse', 'Prise de masse'], ['recomp', 'Recomposition'], ['seche', 'Sèche']];
    openSheet(`<div class="grab"></div><h2>Mon profil</h2>
      <p class="muted lead">Ces informations restent sur ton téléphone. Elles sont facultatives et servent à calculer ton IMC, à suivre ton poids cible et à estimer tes besoins énergétiques.</p>
      <div class="eyebrow mb8">Objectif</div>
      <div class="onb-list">${goals.map(([v, l]) => `<button class="onb-pick ${p.goal === v ? 'on' : ''}" data-action="profile-goal" data-v="${v}"><b>${l}</b></button>`).join('')}</div>
      <div class="row mt16">
        <label class="field grow"><span>Taille (cm)</span><input class="num" inputmode="numeric" data-action="profile" data-k="heightCm" value="${p.heightCm ?? ''}" placeholder="ex. 178"></label>
        <label class="field grow"><span>Poids cible (kg)</span><input class="num" inputmode="decimal" data-action="profile" data-k="targetWeightKg" value="${p.targetWeightKg ?? ''}" placeholder="ex. 75"></label>
      </div>
      <div class="row mt12">
        <label class="field grow"><span>Année de naissance</span><input class="num" inputmode="numeric" data-action="profile" data-k="birthYear" value="${p.birthYear ?? ''}" placeholder="ex. 1996"></label>
        <label class="field grow"><span>Sexe</span><select data-action="profile" data-k="sex"><option value="">—</option><option value="m" ${p.sex === 'm' ? 'selected' : ''}>Homme</option><option value="f" ${p.sex === 'f' ? 'selected' : ''}>Femme</option></select></label>
      </div>
      <p class="muted fs12 mt8">L’âge et le sexe servent à estimer ton métabolisme de repos avec la formule de Mifflin-St Jeor.</p>
      <p class="muted fs12 mt4">Le poids courant vient de tes pesées (Progrès → Corps).</p>
      <button class="btn primary block mt16" data-action="close-sheet">Terminé</button>`);
  }

  // =====================================================================
  //  OBJECTIFS — cadran de progression, création, détail, célébration
  // =====================================================================
  const GOAL_TYPES = [
    ['lift', 'Performance', 'Une charge ou un 1RM estimé sur un exercice.'],
    ['freq', 'Régularité', 'Un nombre de séances par semaine, sur plusieurs semaines.'],
    ['volume', 'Volume', 'Des séries par semaine sur un muscle.'],
    ['weight', 'Poids de corps', 'Un poids cible, suivi via tes pesées.'],
    ['waist', 'Tour de taille', 'Une mesure cible, plus parlante que le poids seul.'],
  ];
  const kgs = (v) => v == null ? '—' : fmt1(Math.round(v * 10) / 10);
  function goalTitle(g) {
    if (g.type === 'lift') { const ex = S().ex(g.exId); return `${esc(ex ? ex.name : g.exId)} · ${kgs(g.target)} kg ${g.metric === 'load' ? 'en charge' : '1RM est.'}`; }
    if (g.type === 'freq') return `${g.perWeek} séance${g.perWeek > 1 ? 's' : ''}/sem. pendant ${g.weeks} sem.`;
    if (g.type === 'volume') return `${esc(g.muscle)} · ${g.perWeek} séries/sem. pendant ${g.weeks} sem.`;
    if (g.type === 'weight') return `Poids de corps · ${kgs(g.target)} kg`;
    if (g.type === 'waist') return `Tour de taille · ${kgs(g.target)} cm`;
    return '';
  }
  function goalLine(g, pr, st) {
    if (st === 'achieved') return `Atteint le ${new Date(g.achievedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}.`;
    if (Goals.isProcess(g)) {
      return `${pr.cur}/${g.weeks} semaines validées · cette semaine ${pr.thisWeek}/${g.perWeek}`;
    }
    if (pr.cur == null) return g.type === 'lift' ? 'Pas encore de série enregistrée sur cet exercice.' : 'Ajoute une mesure pour suivre l’écart.';
    const rem = pr.remaining; const sign = rem > 0 ? '+' : '';
    return `Actuel ${kgs(pr.cur)} ${pr.unit} · reste ${sign}${kgs(rem)} ${pr.unit}`;
  }
  function deadlineChip(g, st) {
    if (st === 'overdue') return '<span class="chip ghost">Échéance passée</span>';
    if (!g.deadline || st !== 'active') return '';
    const days = Math.ceil((new Date(g.deadline) - Date.now()) / 864e5);
    return `<span class="chip ghost num">${days > 13 ? Math.round(days / 7) + ' sem.' : days + ' j'}</span>`;
  }
  // Cadran : 60 graduations + arc vermillon, % au centre. L'aiguille n'apparaît qu'à la célébration (cls 'loop') : elle y boucle le tour.
  function goalDial(p, size, cls) {
    const c = 50, R = 40, C = 2 * Math.PI * R, off = (C * (1 - p)).toFixed(1);
    return `<svg class="g-dial ${cls || ''}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true" style="--c:${C.toFixed(1)};--off:${off};--deg:${(p * 360).toFixed(1)}deg">
      ${dialTicks(c, 48, 42, 45)}
      <circle class="trk" cx="50" cy="50" r="${R}"/>
      <circle class="arc" cx="50" cy="50" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${off}" transform="rotate(-90 50 50)"/>
      ${cls === 'loop' ? '<line class="ndl" x1="50" y1="50" x2="50" y2="14"/><circle class="cap" cx="50" cy="50" r="3"/>' : ''}</svg>`;
  }
  function goalRow(g, compact) {
    const pr = Goals.progress(g), st = Goals.status(g, pr);
    const pct = Math.round(pr.p * 100);
    return `<button class="goal-row ${st}" data-action="goal-open" data-id="${esc(g.id)}">
      <span class="g-wrap">${goalDial(st === 'achieved' ? 1 : pr.p, compact ? 52 : 58)}<span class="g-pct num">${pct}<small>%</small></span></span>
      <span class="grow g-txt"><b>${goalTitle(g)}</b><span class="ex-meta">${goalLine(g, pr, st)}</span></span>
      ${deadlineChip(g, st)}</button>`;
  }
  function goalsHomeCard() {
    const act = Goals.active();
    if (!S().goals.filter(g => !g.archived).length) {
      return `<div class="card pad mt22"><div class="between"><div><div class="eyebrow">Objectifs</div>
        <div class="ex-meta mt4">Une charge, un poids, une régularité : fixe un cap mesurable.</div></div>
        <button class="btn sm steel" data-action="goal-new">+ Objectif</button></div></div>`;
    }
    if (!act.length) {
      return `<div class="card pad mt22"><div class="between"><div><div class="eyebrow">Objectifs</div>
        <div class="ex-meta mt4">Tous tes objectifs sont atteints. Le suivant ?</div></div>
        <button class="btn sm steel" data-action="goal-new">+ Objectif</button></div></div>`;
    }
    const more = act.length - 2;
    return `<div class="card pad mt22">
      <div class="between"><div class="eyebrow">Objectifs</div><button class="btn ghost sm" data-nav="progress">${more > 0 ? `+${more} autre${more > 1 ? 's' : ''}` : 'Tout voir'}</button></div>
      <div class="goal-list mt8">${act.slice(0, 2).map(x => goalRow(x.g, true)).join('')}</div></div>`;
  }
  function goalsSection() {
    const all = S().goals.filter(g => !g.archived);
    const act = Goals.active().map(x => x.g);
    const won = all.filter(g => g.achievedAt).sort((a, b) => b.achievedAt.localeCompare(a.achievedAt));
    const arch = S().goals.filter(g => g.archived).length;
    const hasProcess = act.some(Goals.isProcess), hasOutcome = act.some(g => !Goals.isProcess(g));
    let hint = '';
    if (act.length && hasOutcome && !hasProcess) hint = '<p class="muted fs12 mt10">Astuce : associe à ton objectif de résultat un objectif de régularité. Le résultat ne se contrôle pas au jour le jour ; les séances, si.</p>';
    return `<h2 class="h-sec">Objectifs</h2>
    <div class="card pad">
      <div class="between"><div class="eyebrow">${act.length ? `${act.length} en cours` : 'Aucun en cours'}</div><button class="btn ghost sm" data-action="goal-new">+ Objectif</button></div>
      ${act.length ? `<div class="goal-list mt8">${act.map(g => goalRow(g)).join('')}</div>`
        : '<div class="empty pad14"><div class="big">Pas d’objectif</div>Un objectif de résultat (charge, poids) et un objectif d’action (séances/semaine) forment le duo le plus efficace.</div>'}
      ${hint}
      ${won.length ? `<hr class="divider"><div class="eyebrow mb8">Atteints</div><div class="goal-list">${won.slice(0, 5).map(g => goalRow(g, true)).join('')}</div>` : ''}
      ${arch ? `<p class="muted fs11 mt10">${arch} objectif${arch > 1 ? 's' : ''} archivé${arch > 1 ? 's' : ''}. Les archives restent dans tes exports.</p>` : ''}
    </div>`;
  }

  function openGoalNew() {
    openSheet(`<div class="grab"></div><h2>Nouvel objectif</h2>
      <p class="muted lead">Choisis ce que tu veux mesurer. Les valeurs proposées partent de tes données.</p>
      <div class="onb-list">${GOAL_TYPES.map(([v, l, d]) => `<button class="onb-pick" data-action="goal-type" data-v="${v}"><b>${l}</b><span>${d}</span></button>`).join('')}</div>`);
  }
  const DEADLINES = [['', 'Sans échéance'], ['4', '4 semaines'], ['8', '8 semaines'], ['12', '12 semaines'], ['16', '16 semaines']];
  function deadlineSelect(def) {
    return `<label class="field mt12"><span>Échéance</span><select id="gf-deadline">${DEADLINES.map(([v, l]) => `<option value="${v}" ${v === def ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
  }
  function openGoalForm(type, pre) {
    pre = pre || {};
    const sg = Goals.suggest(type, pre);
    let body = '', ok = true;
    const tl = GOAL_TYPES.find(x => x[0] === type)[1];
    if (type === 'lift') {
      const exs = Logic.loggedExercises();
      if (!exs.length) { ok = false; body = '<div class="empty pad14"><div class="big">Aucune série enregistrée</div>Fais une première séance : l’objectif partira de ta vraie charge.</div>'; }
      else {
        const exId = sg.exId || exs[0].id; const s2 = sg.exId ? sg : Goals.suggest('lift', { exId, metric: sg.metric });
        body = `<label class="field"><span>Exercice</span><select id="gf-ex" data-action="goal-refill">${exs.map(x => `<option value="${esc(x.id)}" ${x.id === exId ? 'selected' : ''}>${esc(x.ex.name)}</option>`).join('')}</select></label>
          <label class="field mt12"><span>Mesure</span><select id="gf-metric" data-action="goal-refill"><option value="e1rm" ${s2.metric !== 'load' ? 'selected' : ''}>1RM estimé (tient compte des reps)</option><option value="load" ${s2.metric === 'load' ? 'selected' : ''}>Charge soulevée (au moins 1 rep)</option></select></label>
          <div class="row mt12"><label class="field grow"><span>Actuel (kg)</span><input class="num" disabled value="${kgs(s2.base)}"></label>
          <label class="field grow"><span>Cible (kg)</span><input class="num" inputmode="decimal" id="gf-target" value="${s2.target ?? ''}"></label></div>
          <p class="muted fs12 mt6">Proposé : environ +5 %, arrondi à 2,5 kg. Le 1RM estimé (Epley) est une approximation, moins fiable au-delà de 10 reps.</p>`;
      }
    } else if (type === 'weight' || type === 'waist') {
      const unit = type === 'weight' ? 'kg' : 'cm';
      if (sg.base == null) { ok = false; body = `<div class="empty pad14"><div class="big">Pas encore de mesure</div>Ajoute ${type === 'weight' ? 'une pesée' : 'ton tour de taille'} dans Progrès → Corps, l’objectif partira de là.</div><button class="btn steel block mt12" data-action="body-add">+ Mesure</button>`; }
      else body = `<div class="row"><label class="field grow"><span>Actuel (${unit})</span><input class="num" disabled value="${kgs(sg.base)}"></label>
          <label class="field grow"><span>Cible (${unit})</span><input class="num" inputmode="decimal" id="gf-target" value="${sg.target ?? ''}"></label></div>
          <p class="muted fs12 mt6">${type === 'weight' ? 'Repère : en sèche, 0,5 à 1 % du poids par semaine préserve mieux le muscle. Cette cible devient aussi le poids cible de ton profil.' : 'Tolérance ±0,5 cm : une mesure au ruban varie d’autant d’un jour à l’autre.'}</p>`;
    } else {
      const isVol = type === 'volume';
      body = `${isVol ? `<label class="field"><span>Muscle</span><select id="gf-muscle">${DATA.MUSCLE_GROUPS.map(m => `<option ${m === sg.muscle ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>` : ''}
        <div class="row ${isVol ? 'mt12' : ''}"><label class="field grow"><span>${isVol ? 'Séries / semaine' : 'Séances / semaine'}</span><input class="num" inputmode="numeric" id="gf-per" value="${sg.perWeek}"></label>
        <label class="field grow"><span>Nombre de semaines</span><input class="num" inputmode="numeric" id="gf-weeks" value="${sg.weeks}"></label></div>
        <p class="muted fs12 mt6">${isVol ? 'Repère : 12 à 18 séries/semaine par muscle est une zone réaliste ; au-delà de 20 le gain par série diminue.' : 'Proposé à partir de tes 4 dernières semaines, plafonné à ton programme.'} Les semaines n’ont pas besoin d’être consécutives : une semaine manquée ne remet rien à zéro.</p>`;
    }
    openSheet(`<div class="grab"></div><h2>${tl}</h2>
      <div id="goal-form" data-type="${type}">${body}${ok ? deadlineSelect(Goals.isProcess({ type }) ? '' : '12') : ''}</div>
      ${ok ? '<button class="btn primary block mt16" data-action="goal-create">Créer l’objectif</button>' : ''}
      <button class="btn ghost block mt8" data-action="goal-new">Autre type</button>`);
  }
  function readGoalForm() {
    const f = document.getElementById('goal-form'); const type = f.dataset.type;
    const v = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
    const fields = {};
    if (type === 'lift') { fields.exId = v('gf-ex'); fields.metric = v('gf-metric'); fields.target = num(v('gf-target')); }
    else if (type === 'weight' || type === 'waist') fields.target = num(v('gf-target'));
    else { fields.perWeek = Math.round(num(v('gf-per')) || 0); fields.weeks = Math.round(num(v('gf-weeks')) || 0); if (type === 'volume') fields.muscle = v('gf-muscle'); }
    const dl = v('gf-deadline'); if (dl) fields.deadline = new Date(Date.now() + (+dl) * 7 * 864e5).toISOString();
    return { type, fields };
  }
  async function goalCreate() {
    const { type, fields } = readGoalForm();
    // bornes : on refuse ce qui ne se mesure pas plutôt que de créer un objectif cassé
    if (Goals.isProcess({ type })) {
      const maxPer = type === 'freq' ? 7 : 40;
      if (!(fields.perWeek >= 1 && fields.perWeek <= maxPer) || !(fields.weeks >= 1 && fields.weeks <= 52)) { toast(`Valeurs attendues : 1–${maxPer} par semaine, 1–52 semaines.`); return; }
    } else {
      const lim = type === 'waist' ? [40, 200] : type === 'weight' ? [30, 250] : [1, 500];
      if (fields.target == null || fields.target < lim[0] || fields.target > lim[1]) { toast('Cible hors des bornes plausibles.'); return; }
    }
    const g = Goals.create(type, fields);
    if (type === 'lift' && fields.target <= g.base) { toast('La cible doit dépasser ta valeur actuelle.'); return; }
    if ((type === 'weight' || type === 'waist') && Math.abs(fields.target - g.base) < 0.5) { toast('Cible trop proche de ta mesure actuelle.'); return; }
    S().goals.push(g); await Store.saveGoals();
    if (type === 'weight') { S().settings.profile = S().settings.profile || {}; S().settings.profile.targetWeightKg = fields.target; await Store.saveSettings(); }
    render();
    // Duo résultat + action : proposé une seule fois, si aucun objectif d'action n'est en cours
    if (!Goals.isProcess(g) && !Goals.active().some(x => Goals.isProcess(x.g))) {
      const sg = Goals.suggest('freq');
      openSheet(`<div class="grab"></div><h2>Objectif créé</h2>
        <p class="muted lead">Un résultat se joue sur des semaines ; ce que tu contrôles, c’est la régularité. Les objectifs suivis en duo tiennent mieux.</p>
        <div class="card pad"><div class="eyebrow">Proposition</div><div class="ex-title fs14 mt4">${sg.perWeek} séances/sem. pendant ${sg.weeks} sem.</div></div>
        <button class="btn primary block mt16" data-action="goal-duo" data-per="${sg.perWeek}" data-weeks="${sg.weeks}">Ajouter</button>
        <button class="btn ghost block mt8" data-action="close-sheet">Plus tard</button>`);
    } else { closeSheet(); toast('Objectif créé.'); }
  }
  function openGoalDetail(id) {
    const g = S().goals.find(x => x.id === id); if (!g) return;
    const pr = Goals.progress(g), st = Goals.status(g, pr);
    const pct = Math.round((st === 'achieved' ? 1 : pr.p) * 100);
    let weeksHtml = '';
    if (Goals.isProcess(g) && pr.weeks) weeksHtml = `<div class="g-weeks mt12">${pr.weeks.slice(-12).map(w => `<span class="cpip ${w.n >= g.perWeek ? 'on' : ''} ${w.current ? 'cur' : ''}" title="${w.n}"></span>`).join('')}</div>
      <p class="muted fs11 mt4">Une case par semaine depuis la création (12 dernières). Pleine = ${g.perWeek} ${g.type === 'freq' ? 'séances' : 'séries'} ou plus.</p>`;
    const overdue = st === 'overdue' ? `<div class="tgt mt12"><p class="fs13">L’échéance est passée. C’est le cas de la majorité des objectifs fixés : la date était une estimation, pas un verdict. Prolonger, ajuster la cible ou archiver sont trois décisions normales.</p></div>` : '';
    const canAdjust = st !== 'achieved' && !Goals.isProcess(g);
    openSheet(`<div class="grab"></div><h2>${goalTitle(g)}</h2>
      <div class="g-detail"><span class="g-wrap">${goalDial(pct / 100, 132)}<span class="g-pct num big">${pct}<small>%</small></span></span>
        <div><p class="fs13">${goalLine(g, pr, st)}</p>
        <p class="muted fs12 mt4">Créé le ${new Date(g.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}${g.base != null && !Goals.isProcess(g) ? ` · départ ${kgs(g.base)} ${pr.unit}` : ''}${g.deadline ? ` · échéance ${new Date(g.deadline).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : ''}</p></div></div>
      ${weeksHtml}${overdue}
      ${canAdjust ? `<div class="row mt16" style="align-items:flex-end"><label class="field grow"><span>Ajuster la cible (${pr.unit})</span><input class="num" inputmode="decimal" id="gd-target" value="${g.target}"></label><button class="btn steel" data-action="goal-adjust" data-id="${esc(g.id)}">OK</button></div>` : ''}
      ${st === 'active' || st === 'overdue' ? `<button class="btn ${st === 'overdue' ? 'primary' : 'steel'} block mt12" data-action="goal-extend" data-id="${esc(g.id)}">Prolonger de 4 semaines</button>` : ''}
      ${st === 'achieved' ? `<button class="btn primary block mt12" data-action="goal-next" data-id="${esc(g.id)}">Fixer la suite</button>` : ''}
      <div class="row mt8"><button class="btn ghost grow" data-action="goal-archive" data-id="${esc(g.id)}">Archiver</button>
      <button class="btn ghost grow" data-action="goal-delete" data-id="${esc(g.id)}">Supprimer</button></div>`);
  }
  // Célébration : l'aiguille termine sa boucle, le cadran s'inverse (encre ↔ papier). Pas de volt : réservé aux records.
  function celebrateGoal(g) {
    const pr0 = Math.min(0.92, Math.max(0, (Goals.progress(g).p || 0) - 0.25)); // part d'un peu avant pour montrer la fin de course
    openSheet(`<div class="goal-win">
      <span class="g-wrap">${goalDial(1, 168, 'loop').replace('style="', `style="--from:${pr0.toFixed(2)};`)}</span>
      <div class="eyebrow mt16">Objectif atteint</div>
      <h2 class="mt4">${goalTitle(g)}</h2>
      <p class="fs13">${(() => { const n = Math.max(1, Math.round((new Date(g.achievedAt) - new Date(g.createdAt)) / 864e5)); return `En ${n} jour${n > 1 ? 's' : ''}.`; })()} Note-le, puis fixe le cap suivant quand tu veux.</p>
      <button class="btn primary block mt16" data-action="goal-next" data-id="${esc(g.id)}">Fixer la suite</button>
      <button class="btn ghost block mt8" data-action="close-sheet">Fermer</button></div>`);
  }
  let goalSweeping = false;
  async function goalSweep() {
    if (goalSweeping || !S().goals || !S().goals.length) return;
    goalSweeping = true;
    try {
      const fresh = await Goals.sweep();
      if (fresh.length && !document.getElementById('sheet') && (route === 'home' || route === 'progress')) { render(); celebrateGoal(fresh[0]); }
    } finally { goalSweeping = false; }
  }

  // =====================================================================
  //  ÉNERGIE — cible calorique, journal minimal, boucle adaptative, import Santé
  // =====================================================================
  const kc = (v) => v == null ? '—' : Math.round(v).toLocaleString('fr-FR');
  const DAY_LABEL = (k) => { const t = Energy.key(); const y = Energy.key(Date.now() - 864e5); return k === t ? 'aujourd’hui' : k === y ? 'hier' : new Date(k + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }); };
  function eBar(v, tgt, cls) {
    const p = tgt > 0 ? Math.min(1.25, (v || 0) / tgt) : 0;
    return `<div class="e-bar ${cls || ''} ${p > 1.05 ? 'over' : ''}"><i style="transform:scaleX(${Math.min(1, p).toFixed(3)})"></i></div>`;
  }
  function energyMissing(missing) {
    const needW = missing.includes('poids');
    return `<p class="ex-meta mt4">Pour estimer ta dépense : ${esc(missing.join(', '))}.</p>
      <div class="row mt10">${missing.some(m => m !== 'poids') ? '<button class="btn sm steel" data-action="profile-open">Compléter le profil</button>' : ''}${needW ? '<button class="btn sm ghost" data-action="body-add">+ Pesée</button>' : ''}</div>`;
  }
  function energyHomeCard() {
    const t = Energy.target(); const td = Energy.day();
    if (t.missing.length) return ''; // pas de carte vide sur l'accueil : l'invitation vit dans Progrès
    return `<div class="home-nutrition">
      <div class="between"><div class="eyebrow">Nutrition · aujourd’hui</div>${(() => { const c = Energy.checkin(); return c && c.due ? '<button class="chip warn" data-nav="food">Bilan de la semaine</button>' : '<button class="btn ghost sm" data-nav="food">Ouvrir</button>'; })()}</div>
      <div class="eq-home-food">
        <span class="eq-kcal" style="--pct:${Math.min(100,Math.max(0,100*(td.kcalIn||0)/t.kcal))}%"><b>${Math.round(100*(td.kcalIn||0)/t.kcal)} %</b></span>
        <div class="grow0"><h3>${kc(td.kcalIn||0)} / ${kc(t.kcal)} kcal</h3>
        <p>Protéines　${td.protein||0} / ${t.protein.target} g</p>${eBar(td.protein||0,t.protein.target)}</div>
      </div></div>`;
  }
  function energySection() {
    const t = Energy.target();
    if (t.missing.length) return `<h2 class="h-sec">Énergie</h2><div class="card pad"><div class="eyebrow">Cible calorique</div>${energyMissing(t.missing)}</div>`;
    const td = Energy.day(); const st = Energy.settings(); const ob = t.observed;
    // 7 derniers jours
    const ks = []; for (let i = 6; i >= 0; i--) ks.push(Energy.key(Date.now() - i * 864e5));
    const any = ks.some(k => Energy.day(k).kcalIn > 0);
    const top = Math.max(t.kcal * 1.3, ...ks.map(k => Energy.day(k).kcalIn || 0));
    const cols = any ? `<div class="e-week mt14" style="--tl:${(t.kcal / top).toFixed(3)}">${ks.map(k => { const v = Energy.day(k).kcalIn || 0; return `<div class="c ${k === Energy.key() ? 'today' : ''}"><i style="height:${(v / top * 100).toFixed(1)}%" class="${v ? '' : 'none'}"></i><span>${new Date(k + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'narrow' })}</span></div>`; }).join('')}<b class="tl"></b></div>
      <p class="muted fs11 mt4">7 derniers jours · trait = cible</p>` : '';
    // séances : dépense brute, informative
    const kg = t.bmr.kg; const since = Date.now() - 7 * 864e5;
    const ses = S().sessions.filter(s => new Date(s.date).getTime() >= since && s.durationMin > 0);
    const sesK = ses.reduce((a, s) => a + (Energy.sessionKcal(s.durationMin, kg) || 0), 0);
    const diff = ob.value != null ? Math.round(ob.value - t.formula) : null;
    const maint = ob.value != null
      ? `<p class="fs13"><b>Maintenance observée : ${kc(t.base)} kcal</b> · ${ob.n} jours saisis, apports moyens ${kc(ob.avgIn)} kcal, poids ${ob.slope.perWeek > 0 ? '+' : ''}${fmt1(ob.slope.perWeek)} kg/sem.</p>
         <p class="muted fs12 mt4">Formule : ${kc(t.formula)} kcal (${t.formulaRange.map(kc).join('–')}). ${Math.abs(diff) < 150 ? 'Les deux concordent.' : `Écart de ${diff > 0 ? '+' : ''}${kc(diff)} kcal : il vient le plus souvent d’apports sous-estimés à la saisie ou d’un facteur d’activité mal choisi. Cette estimation repose sur les jours renseignés et la variation du poids.`} Le calcul suppose ~7 700 kcal par kg, une approximation (eau et glycogène faussent les premières semaines).</p>`
      : `<p class="fs13"><b>Maintenance estimée : ${kc(t.formula)} kcal</b> <span class="muted">(${t.formulaRange.map(kc).join('–')})</span></p>
         <p class="muted fs12 mt4">${esc(t.how)}. Mifflin-St Jeor se trompe de plus de 10 % pour environ une personne sur trois.</p>
         <div class="mt10"><div class="between fs12"><span>Boucle adaptative</span><span class="num muted">${ob.n}/${ob.need} jours saisis${ob.slope ? '' : ' · pesées insuffisantes'}</span></div>${eBar(ob.n, ob.need, 'thin')}
         <p class="muted fs11 mt4">Dernière pesée sur 28 jours : ${ob.last ? DAY_LABEL(ob.last) : 'aucune'}. Il faut 14 jours de saisie entre les pesées et au moins 3 pesées, dont une dans les 7 derniers jours.${ob.held ? ' Estimation suspendue : week-ends peu renseignés.' : ''}</p></div>`;
    return `<h2 class="h-sec">Énergie</h2>
    <div class="card pad">
      <div class="between"><div class="eyebrow">Cible du jour</div><span class="chip ${t.baseKind === 'observed' ? 'ok' : 'ghost'}">${t.baseKind === 'observed' ? 'ajustée à tes données' : 'estimation'}</span></div>
      <div class="row mt6" style="align-items:baseline;gap:10px"><span class="big-num">${kc(t.kcal)}<span class="u"> kcal</span></span><span class="muted fs12 num">${kc(t.low)}–${kc(t.high)}</span></div>
      <p class="muted fs12 mt4">${esc(t.rule)}</p>
      <hr class="divider">
      <div class="between"><div class="eyebrow">Aujourd’hui</div><button class="btn ghost sm" data-action="energy-add">+ Saisir</button></div>
      <div class="between fs13 mt8"><span>Apports</span><span class="num">${kc(td.kcalIn || 0)} / ${kc(t.kcal)} kcal</span></div>${eBar(td.kcalIn, t.kcal)}
      <div class="between fs13 mt10"><span>Protéines</span><span class="num">${td.protein || 0} / ${t.protein.lo}–${t.protein.hi} g</span></div>${eBar(td.protein, t.protein.target, 'prot')}
      ${td.activeKcal || td.steps ? `<div class="wrap mt10">${td.activeKcal ? `<span class="chip ghost num">${kc(td.activeKcal)} kcal actives</span>` : ''}${td.steps ? `<span class="chip ghost num">${kc(td.steps)} pas</span>` : ''}</div>` : ''}
      ${cols}
      <div class="tgt mt14">${maint}</div>
      <p class="muted fs12 mt10">Protéines : ${t.protein.lo}–${t.protein.hi} g/j (${t.protein.lo === Math.round(kg * 1.8) ? '1,8' : '1,6'}–2,2 g/kg).${ses.length ? ` Séances des 7 derniers jours : ≈ ${kc(sesK)} kcal brutes, ${st.source === 'tracked' ? 'incluses dans l’énergie active importée (non ajoutées)' : st.source === 'detail' ? 'comptées en net (MET − 1) avec tes pas, voir l’onglet Nutrition' : 'déjà comprises dans le facteur d’activité (non ajoutées)'}.` : ''}</p>
      <button class="btn steel block mt12" data-action="energy-settings">Activité &amp; calcul</button>
    </div>`;
  }

  let energyDate = null;
  function openEnergyAdd(k) {
    k = k || energyDate || Energy.key(); energyDate = k;
    const d = Energy.day(k);
    const opts = [0, 1, 2].map(i => Energy.key(Date.now() - i * 864e5));
    openSheet(`<div class="grab"></div><h2>Saisir mes apports</h2>
      <p class="muted lead">Juste le total : calories et protéines. Pas de base d’aliments : l’étiquette ou ton appli de nutrition suffisent.</p>
      <label class="field"><span>Jour</span><select data-action="energy-date">${opts.map(o => `<option value="${o}" ${o === k ? 'selected' : ''}>${DAY_LABEL(o)}</option>`).join('')}</select></label>
      <p class="fs13 mt10">Total ${DAY_LABEL(k)} : <b class="num">${kc(d.kcalIn || 0)} kcal · ${d.protein || 0} g prot.</b></p>
      <div class="row mt10"><label class="field grow"><span>Calories</span><input class="num" inputmode="numeric" id="en-kcal" placeholder="ex. 650"></label>
        <label class="field grow"><span>Protéines (g)</span><input class="num" inputmode="numeric" id="en-prot" placeholder="ex. 40"></label></div>
      <button class="btn primary block mt16" data-action="energy-save" data-mode="add">Ajouter au total</button>
      <button class="btn ghost block mt8" data-action="energy-save" data-mode="set">Remplacer le total du jour</button>`);
  }
  async function energySave(mode) {
    const kcal = num(document.getElementById('en-kcal').value), prot = num(document.getElementById('en-prot').value);
    if (kcal == null && prot == null) { toast('Rien à enregistrer.'); return; }
    if ((kcal != null && (kcal < 0 || kcal > 15000)) || (prot != null && (prot < 0 || prot > 600))) { toast('Valeur hors des bornes plausibles.'); return; }
    const k = energyDate || Energy.key();
    if (Food.list(k).length) { // un journal détaillé fait foi pour ce jour : on ajoute une entrée rapide plutôt que d'écraser
      if (mode === 'set') { toast('Ce jour a un journal de repas : modifie-le dans Nutrition.'); return; }
      await Food.add(k, { meal: Food.mealNow(), fid: null, name: 'Ajout rapide', g: 0, kcal: Math.round(kcal || 0), p: prot || 0, c: 0, f: 0, fib: 0 });
      energyDate = null; closeSheet(); render(); toast('Ajouté au journal du jour.'); return;
    }
    await Energy.ingest({ date: k, kcalIn: kcal, protein: prot, mode, source: 'manuel' });
    energyDate = null; closeSheet(); render(); toast(mode === 'set' ? 'Total remplacé.' : 'Ajouté.');
  }
  function openEnergySettings() {
    const st = Energy.settings(); const p = S().settings.profile || {};
    const act = Energy.activeAvg();
    openSheet(`<div class="grab"></div><h2>Activité &amp; calcul</h2>
      <p class="muted lead">Une seule source pour l’activité, sinon les séances seraient comptées deux fois.</p>
      <div class="onb-list">
        <button class="onb-pick ${st.source === 'detail' ? 'on' : ''}" data-action="energy-source" data-v="detail"><b>Pas + séances</b><span>Métabolisme + digestion + pas + séances estimés. Il faut au moins 3 jours de pas sur 7.</span></button>
        <button class="onb-pick ${st.source === 'factor' ? 'on' : ''}" data-action="energy-source" data-v="factor"><b>Facteur d’activité</b><span>Déclaratif, séances comprises. Le plus simple, le moins précis.</span></button>
        <button class="onb-pick ${st.source === 'tracked' ? 'on' : ''}" data-action="energy-source" data-v="tracked"><b>Énergie active importée</b><span>${act ? `Moyenne ${kc(act.value)} kcal sur ${act.n} j.` : 'Depuis Santé (iPhone), via le Raccourci. Au moins 3 jours requis.'}</span></button>
      </div>
      ${st.source !== 'tracked' ? `<div class="eyebrow mt16 mb8">Niveau d’activité${st.source === 'detail' ? ' (repli si pas insuffisants)' : ''}</div>
      <div class="onb-list">${Energy.FACTORS.map(([f, l, d]) => `<button class="onb-pick ${+st.activity === f ? 'on' : ''}" data-action="energy-factor" data-v="${f}"><b>${l} · ×${fmt1(f)}</b><span>${d}</span></button>`).join('')}</div>` : ''}
      <label class="field mt16"><span>Masse grasse (%) · facultatif</span><input class="num" inputmode="decimal" data-action="profile" data-k="bodyFatPct" value="${p.bodyFatPct ?? ''}" placeholder="ex. 15"></label>
      <p class="muted fs12 mt6">Avec un % de masse grasse, la formule de Katch-McArdle est affichée en comparaison. Sa précision dépend entièrement de la mesure (une balance à impédance peut se tromper de plusieurs points).${(() => { const b = Energy.bmr(); return b.katch ? ` Repos : Mifflin ${kc(b.value)} kcal · Katch ${kc(b.katch)} kcal.` : ''; })()}</p>
      <button class="btn steel block mt12" data-action="energy-health">Importer depuis Santé (iPhone)</button>
      <button class="btn primary block mt8" data-action="close-sheet">Terminé</button>`);
  }
  function syncTemplate() { return location.origin + location.pathname + '#sync?date=AAAA-MM-JJ&kcal=…&steps=…&kg=…'; }
  function openHealthGuide() {
    openSheet(`<div class="grab"></div><h2>Importer depuis Santé</h2>
      <p class="muted lead">Une app web ne peut pas lire Apple Santé directement. Un Raccourci iOS fait le pont : il lit tes données et les copie, tu les colles ici. Rien ne passe par un serveur.</p>
      <ol class="steps fs13">
        <li>App <b>Raccourcis</b> → <b>+</b> → ajoute <b>Rechercher des échantillons de santé</b> : type <i>Énergie active</i>, aujourd’hui, regroupés par jour.</li>
        <li>Recommence pour <i>Pas</i> et, si tu veux, <i>Poids</i> (le plus récent).</li>
        <li>Ajoute <b>Texte</b> : <code>chrono-sync?kcal=[Énergie]&amp;steps=[Pas]&amp;kg=[Poids]</code> en insérant les variables.</li>
        <li>Termine par <b>Copier dans le presse-papiers</b>. Lance le Raccourci le soir, puis ouvre Chronographe et touche <b>Coller</b>.</li>
      </ol>
      <p class="muted fs12 mt8">Pourquoi pas un lien direct ? Sur iPhone, une app installée sur l’écran d’accueil n’a pas le même stockage que Safari : un lien ouvert par le Raccourci enregistrerait les données dans Safari, pas ici. Sur Android ou ordinateur, le lien fonctionne : <code class="wrap-any">${esc(syncTemplate())}</code></p>
      <button class="btn primary block mt16" data-action="energy-paste">Coller depuis le presse-papiers</button>
      <label class="field mt12"><span>…ou colle le texte ici</span><textarea id="en-paste" rows="2" placeholder="chrono-sync?kcal=512&amp;steps=8400&amp;kg=78.2"></textarea></label>
      <button class="btn ghost block mt8" data-action="energy-paste-text">Lire le texte</button>`);
  }
  let pendingSync = null;
  function openSyncConfirm(o, origin) {
    pendingSync = o;
    const rows = [['Énergie active', o.activeKcal, 'kcal'], ['Pas', o.steps, ''], ['Poids', o.weightKg, 'kg'], ['Apports', o.kcalIn, 'kcal'], ['Protéines', o.protein, 'g']]
      .filter(r => r[1] != null).map(r => `<div class="between fs14 mt6"><span>${r[0]}</span><b class="num">${r[2] === 'kg' ? fmt1(r[1]) : kc(r[1])} ${r[2]}</b></div>`).join('');
    openSheet(`<div class="grab"></div><h2>Données reçues</h2>
      <p class="muted lead">${origin === 'link' ? 'Depuis un lien.' : 'Depuis le presse-papiers.'} Jour : <b>${DAY_LABEL(o.date || Energy.key())}</b>. Rien n’est enregistré sans ton accord.</p>
      <div class="card pad">${rows}</div>
      <p class="muted fs12 mt8">Les valeurs du même jour remplacent les précédentes importées (pas d’addition).</p>
      <button class="btn primary block mt16" data-action="energy-sync-ok">Enregistrer</button>
      <button class="btn ghost block mt8" data-action="close-sheet">Ignorer</button>`);
  }
  function handleSyncText(txt, origin) {
    const o = Energy.parseSync(txt);
    if (!o) { toast('Aucune donnée reconnue. Attendu : chrono-sync?kcal=…&steps=…'); return; }
    openSyncConfirm(o, origin);
  }
  function checkSyncHash() {
    if (!/^#sync\b/.test(location.hash)) return;
    const txt = location.hash.slice(1);
    // l'URL est nettoyée tout de suite : les données de santé ne restent pas dans l'historique
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (S().settings.onboarded) handleSyncText(txt, 'link');
  }

  // =====================================================================
  //  NUTRITION — onglet à part : journal par repas, macros, dépense, déficit (v25)
  // =====================================================================
  let foodDay = null;                       // jour affiché (null = aujourd'hui)
  const fdKey = () => foodDay || Energy.key();
  const fxLast = {};                        // dernières valeurs : anneaux, barres et compteurs repartent de là
  let fxFresh = null;                       // id de l'entrée qui vient d'être ajoutée (surbrillance)
  const g1 = (v) => fmt1(Math.round((v || 0) * 10) / 10);
  const g0 = (v) => Math.round(v || 0);
  const pctOf = (v, t) => t > 0 ? Math.max(0, Math.min(1, (v || 0) / t)) : 0;

  // Anime --p de la valeur précédente vers la nouvelle (anneaux SVG, barres) + compteurs numériques.
  function syncFx() {
    const rm = reducedMotion();
    const els = document.querySelectorAll('[data-fxk]');
    els.forEach(el => { const prev = fxLast[el.dataset.fxk]; el.style.setProperty('--p', rm ? el.dataset.p : (prev != null ? prev : 0)); });
    if (els.length) void document.body.offsetWidth; // fige l'état de départ avant la transition
    els.forEach(el => { el.style.setProperty('--p', el.dataset.p); fxLast[el.dataset.fxk] = el.dataset.p; });
    document.querySelectorAll('[data-cnt]').forEach(el => {
      const k = el.dataset.cnt, to = +el.dataset.v, from = fxLast['n' + k] != null ? fxLast['n' + k] : 0; fxLast['n' + k] = to;
      el.textContent = kc(to);
    });
  }
  const fxAttr = (k, p) => `data-fxk="${k}" data-p="${(+p).toFixed(4)}"`;

  const FOOD_IC = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v8a2 2 0 0 0 2 2v8"/><path d="M5 3v5M9 3v5"/><path d="M17 21V3c-2.2 1.2-3 3.6-3 7h3"/></svg>';
  const SRC_LABEL = { ciqual: 'CIQUAL 2025', user: 'mon aliment', off: 'Open Food Facts', type: 'valeur type' };

  function viewFood() {
    const k = fdKey(), today = Energy.key(), isToday = k === today;
    const pl = Food.plan(); const tt = Food.totals(k); const miss = pl.missing && pl.missing.length;
    if (!Food.ready()) Food.load().then(() => { if (route === 'food') render(); }).catch(() => {});
    const label = isToday ? 'Aujourd’hui' : DAY_LABEL(k).replace(/^./, c => c.toUpperCase());
    const dateTxt = new Date(k + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });


    const md = Food.mode(); const protMode = md === 'proteines';
    // ---- anneau : calories, ou protéines en mode « protéines d'abord » ----
    const tgt = miss ? 0 : protMode ? pl.p : pl.kcal; const eaten = protMode ? tt.p : tt.kcal; const over = tgt && eaten > tgt;
    const unitR = protMode ? 'g de protéines' : 'kcal';
    const ring = `<div class="f-ring ${over ? 'over' : ''}">
      <svg viewBox="0 0 200 200" aria-hidden="true">${dialTicks(100, 97, 88, 92)}
        <circle class="trk" cx="100" cy="100" r="78" pathLength="100"/>
        <circle class="val" cx="100" cy="100" r="78" pathLength="100" ${fxAttr('ring', tgt ? pctOf(eaten, tgt) : 0)}/>
        ${over ? `<circle class="ovr" cx="100" cy="100" r="78" pathLength="100" ${fxAttr('ringo', pctOf(eaten - tgt, tgt))}/>` : ''}
      </svg>
      <div class="f-ring-c"><span class="big-num" data-cnt="eaten" data-v="${Math.round(eaten)}">${kc(eaten)}</span>
        <span class="muted fs12">${tgt ? `sur ${kc(tgt)} ${unitR}` : protMode ? 'g de protéines' : 'kcal consommées'}</span>
        ${tgt?`<b>${Math.round(100*eaten/tgt)} %</b>`:''}</div>
    </div>`;
    const balance=tgt ? (over ? (protMode?'Objectif atteint':('+'+kc(eaten-tgt)+' kcal au-dessus')) : ('Reste '+kc(tgt-eaten)+(protMode?' g':' kcal'))) : '';
    const macro = (cls,name,v,t,u) => `<div class="f-mac ${cls}"><div class="between">
      <b class="grow">${name}</b><span>${g0(v)}${t?' / '+g0(t):''} ${u}</span>
      <span class="eq-percent">${t?Math.round(v/t*100)+' %':'—'}</span></div>
      <div class="f-bar"><i ${fxAttr('m'+cls,t?pctOf(v,t):0)}></i></div></div>`;
    const hero = `<section class="card pad f-hero">
      <div class="f-day">
        <button class="f-arrow" data-action="food-day" data-d="-1" aria-label="Jour précédent">‹</button>
        <div class="f-day-c"><b>${esc(label)}</b><span class="muted fs12">${esc(dateTxt)}</span></div>
        <button class="f-arrow" data-action="food-day" data-d="1" aria-label="Jour suivant" ${isToday ? 'disabled' : ''}>›</button>
      </div>
      <div class="eq-food">${ring}<img src="assets/fruit.webp" alt=""></div><div class="eq-balance">${balance}</div>
      ${protMode ? '<p class="muted fs12 mt6 f-mode-note">Mode « protéines d’abord » : les calories restent calculées en arrière-plan pour ajuster ta cible, sans être affichées.</p>' : `<div class="f-macs">
        ${macro('p', 'Protéines', tt.p, miss ? 0 : pl.p, 'g')}
        ${macro('c', 'Glucides', tt.c, miss ? 0 : pl.c, 'g')}
        ${macro('f', 'Lipides', tt.f, miss ? 0 : pl.f, 'g')}
      </div>`}
      ${tt.partial ? '<p class="muted fs12 mt10">Totaux partiels. Certaines valeurs nutritionnelles sont inconnues.</p>' : ''}
      ${macro('fib','Fibres',tt.fib,pl.fib||30,'g')}
      ${miss ? `<div class="tgt mt12"><p class="fs13"><b>Objectifs personnalisés</b> : il manque ${esc(pl.missing.join(', '))} pour calculer ta dépense et tes macros. Tu peux déjà noter tes repas.</p>
        <div class="row mt10">${pl.missing.some(m => m !== 'poids') ? '<button class="btn sm steel" data-action="profile-open">Compléter le profil</button>' : ''}${pl.missing.includes('poids') ? '<button class="btn sm ghost" data-action="body-add">+ Pesée</button>' : ''}</div></div>` : ''}
    </section>`;

    // ---- repas ----
    const yk = Energy.key(new Date(k + 'T12:00').getTime() - 864e5);
    const perMeal = miss ? 0 : pl.perMeal;
    const meals = [...Food.MEALS].sort(([a],[b])=>"blsd".indexOf(a)-"blsd".indexOf(b)).map(([m, name]) => {
      const items = Food.list(k).filter(e => e.meal === m); const mt = Food.totals(k, m);
      const canCopy = !items.length && Food.list(yk).some(e => e.meal === m);
      const protOk = perMeal && mt.p >= perMeal;
      return `<div class="card f-meal ${!items.length&&!canCopy?'eq-empty':''}" data-meal="${m}">
        <div class="f-meal-h"><div><b>${name}</b>${items.length ? `<span class="muted fs12 num"> · P ${g0(mt.p)} g${protOk ? ' <span class="f-dot" title="≥ 0,4 g/kg de protéines"></span>' : ''}</span>` : ''}</div>
          <span class="num f-meal-k">${items.length ? (protMode ? g0(mt.p) + ' g P' : kc(mt.kcal) + ' kcal') : ''}</span></div>
        ${items.length ? `<ul class="f-items">${items.map(e => `<li class="${e.id === fxFresh ? 'fresh' : ''}"><button class="f-it" data-action="food-entry" data-id="${e.id}">
          <span class="f-it-n">${esc(e.name)}</span><span class="f-it-m num">${e.g ? `${g0(e.g)} g · ` : ''}${protMode ? `P ${g1(e.p)} g` : `${kc(e.kcal)} kcal`}</span></button></li>`).join('')}</ul>` : ''}
        <div class="f-meal-f">
          <button class="btn sm ghost f-add" data-action="food-add" data-meal="${m}" aria-label="Ajouter · ${name}">＋<span> Ajouter</span></button>
          ${canCopy ? `<button class="btn sm ghost" data-action="food-copy" data-meal="${m}">Comme ${k === today ? 'hier' : 'la veille'}</button>` : ''}
          ${items.length >= 2 ? `<button class="btn sm ghost" data-action="food-recipe" data-meal="${m}">Enregistrer en recette</button>` : ''}
        </div></div>`;
    }).join('');

    if (md === 'pause') return `${foodMotiveCard()}${foodPauseCard()}${foodTrendCard()}`;
    return `${isToday ? foodCheckinCard() : ''}${hero}
      <div class="meal-key">${perMeal ? `<span class="muted fs11">● ≥ ${perMeal} g de protéines (0,4 g/kg)</span>` : ''}</div>
      <div class="f-meals">${meals}</div>
      ${foodMotiveCard()}
      ${protMode ? '' : foodBurnCard(k, tt)}
      ${protMode ? '' : foodWeekCard(k)}
      ${foodTrendCard()}
      ${foodPlanCard(pl, protMode)}
      <p class="muted fs11 mt16 f-cred">Composition : CIQUAL 2025, ANSES (Licence Ouverte Etalab 2.0) · produits scannés : Open Food Facts (ODbL). Les quantités sont les tiennes ; une étude sur 31 essais montre qu’on sous-estime en moyenne ses apports de 300 à 600 kcal/j : la régularité compte plus que la précision.</p>`;
  }

  // ---- bilan énergétique du jour : dépense décomposée, apport, déficit ----
  function foodBurnCard(k, tt) {
    const b = Energy.dayBurn(k, tt.kcal);
    if (b.missing && b.missing.length) return `<h2 class="h-sec">Dépense &amp; déficit</h2><div class="card pad"><div class="eyebrow">Dépense estimée</div>${energyMissing(b.missing)}</div>`;
    const st = Energy.settings(); const a = b.act;
    // pas manquants en mode détaillé : on comble avec la moyenne si possible, sinon on le signale
    let parts = b.parts.slice(), noSteps = false;
    if (b.how === 'detail' && !a.steps) {
      const avg = Energy.detailAvg();
      if (avg) parts = parts.map(p => p[0] === 'steps' ? ['steps', 'Pas (moy. 7 j)', Math.round(avg.steps)] : p);
      else noSteps = true;
    }
    const total = parts.reduce((x, p) => x + p[2], 0);
    const col = { bmr: 'var(--ink)', fac: 'var(--ink-2)', tef: 'var(--muted)', steps: 'var(--mac-c)', sess: 'var(--signal)', act: 'var(--signal)' };
    const seg = parts.filter(p => p[2] > 0).map(p => `<i style="flex:${p[2].toFixed(0)} 1 0;background:${col[p[0]]}" title="${esc(p[1])}"></i>`).join('');
    const rows = parts.map(p => `<div class="between fs13 mt6"><span><span class="f-sw" style="background:${col[p[0]]}"></span>${esc(p[1])}</span><span class="num">${kc(p[2])} kcal</span></div>`).join('');
    const stepsLine = a.steps
      ? `${kc(a.steps.steps)} pas · ${fmt1(Math.round(a.steps.km * 10) / 10)} km · ≈ ${kc(a.steps.kcal)} kcal`
      : 'Pas non saisis';
    const sess = a.sessions.map(s => `<div class="between fs12 mt4 muted"><span>${esc(s.name || 'Séance')} · ${s.min} min${s.cardio ? ` (dont ${s.cardio} cardio)` : ''}</span><span class="num">≈ ${kc(s.kcal)} kcal</span></div>`).join('');
    const bal = tt.kcal > 0 ? Math.round(tt.kcal - total) : null;
    const balTxt = bal == null ? '<p class="muted fs13">Note tes repas pour voir ton déficit du jour.</p>'
      : `<div class="f-bal ${bal < 0 ? 'def' : 'sur'}"><span class="eyebrow">${bal < 0 ? 'Déficit du jour' : 'Surplus du jour'}</span>
          <span class="big-num sm num">${bal < 0 ? '−' : '+'}<span data-cnt="bal" data-v="${Math.abs(bal)}">${kc(Math.abs(bal))}</span><span class="u"> kcal</span></span>
          <span class="muted fs12">≈ ${bal < 0 ? '−' : '+'}${kc(Math.abs(bal) / 7.7)} g de tissu (règle 7 700 kcal/kg, valable à court terme seulement)</span></div>`;
    return `<h2 class="h-sec">Dépense &amp; déficit</h2>
    <div class="card pad f-burn">
      <div class="between"><div class="eyebrow">Dépense estimée</div><button class="btn ghost sm" data-action="food-burn-info">Calcul</button></div>
      <div class="row mt6" style="align-items:baseline;gap:10px"><span class="big-num"><span data-cnt="burn" data-v="${Math.round(total)}">${kc(total)}</span><span class="u"> kcal</span></span><span class="muted fs12 num">${kc(Energy.r50(total * 0.9))}–${kc(Energy.r50(total * 1.1))}</span></div>
      <div class="f-stack mt10">${seg}</div>
      ${rows}
      ${noSteps ? '<p class="chip warn mt8">Pas manquants : dépense sous-estimée</p>' : ''}
      <hr class="divider">
      <div class="between"><div><div class="eyebrow">Pas</div><div class="fs13 mt4 num">${stepsLine}</div></div><button class="btn sm steel" data-action="food-steps">${a.steps ? 'Modifier' : '+ Pas'}</button></div>
      ${a.sessions.length ? `<div class="mt12"><div class="eyebrow">Séance${a.sessions.length > 1 ? 's' : ''} du jour · intensité ${esc((Energy.METS.find(m => m[0] === +st.met) || [0, 'soutenue'])[1].toLowerCase())}</div>${sess}</div>` : ''}
      ${b.how === 'factor' ? `<p class="muted fs12 mt10">Mode « facteur d’activité » : tes pas et séances sont déjà comptés dans le ×${fmt1(st.activity)}.</p><button class="btn sm ghost mt6" data-action="food-src" data-v="detail">Compter pas + séances à la place</button>` : ''}
      <hr class="divider">
      ${balTxt}
    </div>`;
  }

  // ---- semaine : bilan jour par jour (barres divergentes autour de l'équilibre) ----
  function foodWeekCard(k) {
    const ks = []; const end = new Date(k + 'T12:00').getTime(); for (let i = 6; i >= 0; i--) ks.push(Energy.key(end - i * 864e5));
    const rows = ks.map(x => { const inn = Energy.day(x).kcalIn || 0; const b = inn ? Energy.dayBurn(x, inn) : null; return { k: x, inn, bal: b && !b.missing.length ? inn - b.total : null }; });
    const withBal = rows.filter(r => r.bal != null);
    if (!withBal.length) return '';
    const top = Math.max(300, ...withBal.map(r => Math.abs(r.bal)));
    const sum = withBal.reduce((a, r) => a + r.bal, 0);
    const bars = rows.map((r, i) => `<div class="c ${r.k === k ? 'today' : ''}">
        <div class="up">${r.bal != null && r.bal > 0 ? `<i ${fxAttr('wu' + i, r.bal / top)}></i>` : ''}</div>
        <div class="dn">${r.bal != null && r.bal < 0 ? `<i ${fxAttr('wd' + i, -r.bal / top)}></i>` : ''}</div>
        <span>${new Date(r.k + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'narrow' })}</span></div>`).join('');
    const logged = Food.loggedDays(7);
    return `<h2 class="h-sec">Semaine</h2>
    <div class="card pad">
      <div class="between"><div class="eyebrow">Bilan sur ${withBal.length} jour${withBal.length > 1 ? 's' : ''} notés</div><span class="chip ${logged >= 5 ? 'ok' : 'ghost'} num">${logged}/7 j complets</span></div>
      <div class="row mt6" style="align-items:baseline;gap:10px"><span class="big-num sm num">${sum < 0 ? '−' : '+'}${kc(Math.abs(sum))}<span class="u"> kcal</span></span>
        <span class="muted fs12">≈ ${sum < 0 ? '−' : '+'}${fmt1(Math.round(Math.abs(sum) / 770) / 10)} kg</span></div>
      <div class="f-week mt12">${bars}<b class="axis"></b></div>
      <p class="muted fs11 mt6">Au-dessus : surplus · en dessous : déficit. Un jour « complet » = au moins 2 repas notés ; c’est la régularité qui rend le bilan fiable, pas la précision d’un jour isolé.</p>
    </div>`;
  }

  // ---- plan : objectif, rythme, cible, macros, projection ----
  const GOAL_TXT = { seche: 'Sèche / perte de poids', maintien: 'Maintien', recomp: 'Recomposition', masse: 'Prise de masse' };
  // Question de motivation (facultative, une fois) : le risque de troubles alimentaires liés au comptage est plus
  // élevé quand la motivation est l'apparence/le poids (études corrélationnelles) → on propose alors le mode protéines.
  function foodMotiveCard() {
    const pr = Food.prefs(); if (pr.motive) return '';
    const pick = (v, l, d) => `<button class="onb-pick" data-action="food-motive" data-v="${v}"><b>${l}</b><span>${d}</span></button>`;
    return `<section class="card pad f-intro mt14">
      <div class="eyebrow">Personnaliser le journal</div>
      <p class="fs15 mt6"><b>Pourquoi tu suis ce que tu manges ?</b></p>
      <p class="muted fs12 mt4">Facultatif. Tu peux modifier cet affichage à tout moment.</p>
      <div class="onb-list mt10">${pick('perf', 'Performance', 'Progresser à l’entraînement')}${pick('sante', 'Santé', 'Manger mieux, plus régulièrement')}${pick('silhouette', 'Silhouette / poids', 'Perdre ou prendre du poids')}</div>
      <button class="btn ghost sm mt8" data-action="food-motive" data-v="skip">Passer</button>
    </section>`;
  }
  function foodPauseCard() {
    return `<section class="card pad f-pause">
      <div class="eyebrow">Suivi en pause</div>
      <p class="fs15 mt6"><b>Rien à noter pour l’instant.</b></p>
      <p class="muted fs13 mt4">Ton historique est intact. Une pause n’est pas un échec : la régularité sur des mois compte plus qu’une série ininterrompue.</p>
      <button class="btn primary block mt14" data-action="food-mode" data-v="complet">Reprendre le suivi complet</button>
      <button class="btn ghost block mt8" data-action="food-mode" data-v="proteines">Reprendre avec les protéines seulement</button>
    </section>`;
  }
  // Bilan hebdomadaire : propose, l'utilisateur valide (pas d'ajustement automatique).
  function foodCheckinCard() {
    const c = Energy.checkin(); if (!c || !c.due) return '';
    const tr = c.trendRate != null ? `${c.trendRate > 0 ? '+' : c.trendRate < 0 ? '−' : ''}${fmt1(Math.abs(Math.round(c.trendRate * 100) / 100))} kg/sem` : 'pas assez de pesées';
    const gr = `${c.goalRate > 0 ? '+' : c.goalRate < 0 ? '−' : ''}${fmt1(Math.abs(Math.round(c.goalRate * 100) / 100))} kg/sem`;
    const same = c.delta === 0;
    return `<section class="card pad f-check mb14">
      <div class="between"><div class="eyebrow">Bilan de la semaine</div><span class="chip ghost num">${c.logged}/7 j retenus</span></div>
      <p class="fs13 muted mt10">${c.coverage} jours de saisie entre les pesées · ${c.last ? 'dernière pesée ' + DAY_LABEL(c.last) : 'aucune pesée sur 28 jours'}</p>
      <div class="f-check-g mt10">
        <div><span class="muted fs11">Poids tendance</span><b class="num">${tr}</b></div>
        <div><span class="muted fs11">Visé</span><b class="num">${gr}</b></div>
        <div><span class="muted fs11">Maintenance</span><b class="num">${kc(c.base)}</b></div>
      </div>
      <p class="fs14 mt12">${same ? `Ta cible reste à <b class="num">${kc(c.cur)} kcal</b> : les données ne justifient pas de changement.` : `Proposition : <b class="num">${kc(c.cur)} → ${kc(c.proposal)} kcal</b> (${c.delta > 0 ? '+' : '−'}${kc(Math.abs(c.delta))}).`}</p>
      <p class="muted fs12 mt4">${c.baseKind === 'observed' ? 'Calculé sur ce que tu as noté et l’évolution réelle de ton poids.' : 'Estimation par formule. Il faut 14 jours renseignés entre les pesées et une pesée récente pour estimer ta maintenance observée.'}${c.insufficient ? ' Dernière cible validée conservée faute de données récentes.' : ''}${c.capped ? ' Pas limité à 150 kcal par semaine pour éviter les à-coups.' : ''}</p>
      ${c.weekendGap ? `<p class="chip warn mt8">Week-ends peu notés</p><p class="muted fs12 mt4">${c.held ? 'La cible recalculée était plus basse, mais ' : ''}tes jours de semaine sont notés et pas tes week-ends : on y mange souvent plus, donc ta moyenne est probablement sous-estimée.${c.held ? ' Je ne propose pas de baisse tant que les week-ends manquent.' : ''}</p>` : ''}
      <div class="row mt12"><button class="btn primary grow" data-action="food-checkin-ok" data-v="${c.proposal}">${same ? 'OK' : 'Appliquer'}</button>${same ? '' : `<button class="btn ghost grow" data-action="food-checkin-keep">Garder ${kc(c.cur)}</button>`}</div>
    </section>`;
  }
  // Poids tendance : pesées brutes (points) + moyenne exponentielle (trait).
  function foodTrendCard() {
    const tr = Energy.trend(56); if (!tr || tr.n < 2) return `<h2 class="h-sec">Poids tendance</h2><div class="card pad"><p class="fs13">Pèse-toi 3 à 7 fois par semaine, au réveil : la tendance lisse l’eau et le glycogène qui font varier le poids de 1 à 2 kg d’un jour à l’autre.</p><button class="btn sm steel mt10" data-action="body-add">+ Pesée</button></div>`;
    const pts = tr.series.filter(p => p.trend != null);
    const vals = pts.flatMap(p => p.raw != null ? [p.raw, p.trend] : [p.trend]);
    const lo = Math.min(...vals) - 0.3, hi = Math.max(...vals) + 0.3; const W = 320, H = 110;
    const x = (i) => (i / Math.max(1, pts.length - 1)) * (W - 12) + 6, y = (v) => H - 8 - (v - lo) / (hi - lo) * (H - 16);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.trend).toFixed(1)}`).join('');
    const dots = pts.map((p, i) => p.raw != null ? `<circle cx="${x(i).toFixed(1)}" cy="${y(p.raw).toFixed(1)}" r="2.6"/>` : '').join('');
    const pw = tr.perWeek;
    return `<h2 class="h-sec">Poids tendance</h2>
    <div class="card pad">
      <div class="between"><div class="row" style="align-items:baseline;gap:8px"><span class="big-num sm num">${fmt1(Math.round(tr.cur * 10) / 10)}<span class="u"> kg</span></span>
        ${pw != null ? `<span class="muted fs12 num">${pw > 0 ? '+' : pw < 0 ? '−' : ''}${fmt1(Math.abs(Math.round(pw * 100) / 100))} kg/sem</span>` : ''}</div>
        <button class="btn sm ghost" data-action="body-add">+ Pesée</button></div>
      <svg class="f-trend mt10" viewBox="0 0 ${W} ${H}" aria-label="Courbe de poids">
        <g class="dots">${dots}</g><path class="ln" d="${line}" pathLength="1"/></svg>
      <p class="muted fs11 mt6">Points : pesées. Trait : tendance (moyenne exponentielle, α = 0,1). Elle a environ une semaine de retard sur un vrai changement : c’est le prix du lissage.</p>
    </div>`;
  }
  function foodPlanCard(pl, protMode) {
    if (pl.missing && pl.missing.length) return '';
    if (protMode) return `<h2 class="h-sec">Mon plan</h2><div class="card pad f-plan"><div class="eyebrow">Protéines d’abord</div>
      <div class="row mt6" style="align-items:baseline;gap:10px"><span class="big-num">${pl.p}<span class="u"> g/j</span></span><span class="muted fs12">${esc(pl.protHow)} · ~${pl.perMeal} g par repas</span></div>
      <button class="btn steel block mt14" data-action="food-plan">Réglages &amp; mode de suivi</button></div>`;
    const t = pl.t; const p = S().settings.profile || {}; const kg = t.bmr.kg;
    const pr = p.targetWeightKg ? Energy.project(kg, t.kcal, t.base, +p.targetWeightKg) : null;
    let proj = '';
    if (pr && Math.abs(+p.targetWeightKg - kg) >= 0.5) {
      const dirOk = (+p.targetWeightKg < kg && t.kcal < t.base) || (+p.targetWeightKg > kg && t.kcal > t.base);
      if (!dirOk) proj = `<p class="muted fs12 mt8">Objectif ${fmt1(p.targetWeightKg)} kg : la cible actuelle ne va pas dans ce sens.</p>`;
      else {
        const wk = pr.reach ? Math.round(pr.reach / 7) : null;
        const when = pr.reach ? new Date(Date.now() + pr.reach * 864e5).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : null;
        proj = `<div class="tgt mt12"><p class="fs13"><b>Objectif ${fmt1(p.targetWeightKg)} kg</b> : ${wk ? `≈ ${wk} semaines (vers ${when})` : 'pas atteint en 2 ans à cette cible'}.</p>
          <p class="muted fs12 mt4">La dépense baisse quand le poids baisse : à apport fixe, le poids tend vers ≈ ${fmt1(Math.round(pr.plateau * 10) / 10)} kg.${pr.naive ? ` Le calcul naïf « 7 700 kcal/kg » annoncerait ${Math.round(pr.naive / 7)} semaines : trop optimiste.` : ''} Fourchette réelle large : la cible elle-même est à ±10 %.</p></div>`;
      }
    }
    const kE = (g, f) => Math.round(g * f / pl.kcal * 100);
    return `<h2 class="h-sec">Mon plan</h2>
    <div class="card pad f-plan">
      <div class="between"><div class="eyebrow">${esc(GOAL_TXT[t.goal] || 'Maintien')}</div><span class="chip ${t.onBreak ? 'warn' : t.baseKind === 'observed' ? 'ok' : 'ghost'}">${t.onBreak ? 'pause de régime' : t.locked ? 'validée au bilan' : t.baseKind === 'observed' ? 'ajusté à tes données' : 'estimation'}</span></div>
      <div class="row mt6" style="align-items:baseline;gap:10px"><span class="big-num">${kc(pl.kcal)}<span class="u"> kcal/j</span></span><span class="muted fs12 num">${kc(pl.low)}–${kc(pl.high)}</span></div>
      <p class="muted fs12 mt4">Maintenance ${kc(t.base)} kcal${t.deficit > 0 ? ` − déficit ${kc(t.deficit)} kcal` : t.deficit < 0 ? ` + surplus ${kc(-t.deficit)} kcal` : ''}.${t.floored ? ' Cible remontée au métabolisme de repos : on ne descend pas en dessous.' : ''}</p>
      <div class="f-split mt12"><i class="p" style="flex:${pl.p * 4}"></i><i class="c" style="flex:${pl.c * 4}"></i><i class="f" style="flex:${pl.f * 9}"></i></div>
      <div class="f-split-l fs12 mt6 num"><span><b>${pl.p} g</b> prot. <i>${kE(pl.p, 4)} %</i></span><span><b>${pl.c} g</b> gluc. <i>${kE(pl.c, 4)} %</i></span><span><b>${pl.f} g</b> lip. <i>${kE(pl.f, 9)} %</i></span></div>
      ${pl.warn.map(w => `<p class="chip warn mt8">${esc(w)}</p>`).join('')}
      ${t.onBreak ? `<p class="fs12 mt8">${esc(t.rule)}</p>` : ''}
      ${proj}
      ${t.goal === 'seche' ? (t.onBreak ? '<button class="btn ghost block mt12" data-action="food-break-end">Reprendre le déficit maintenant</button>'
        : '<button class="btn ghost block mt12" data-action="food-break">Pause de régime · 2 semaines à la maintenance</button>') : ''}
      <button class="btn steel block mt8" data-action="food-plan">Régler objectif, rythme &amp; macros</button>
    </div>`;
  }

  // ---------------- feuilles ----------------
  let fAdd = null;   // { meal, tab }
  let fq = null;     // { food, meal, entryId, k }
  function openFoodAdd(meal) {
    fAdd = { meal: meal || Food.mealNow(), tab: fAdd && fAdd.tab || 'rec' };
    const name = (Food.MEALS.find(m => m[0] === fAdd.meal) || [])[1];
    openSheet(`<div class="grab"></div><h2>Ajouter · ${esc(name)}</h2>
      <div class="f-search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input id="f-q" data-fin="search" type="search" placeholder="Riz, poulet, banane…" autocomplete="off" enterkeyhint="search"></div>
      <div class="f-tools">
        <button class="f-tool" data-action="food-barcode"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6v12M7 6v12M11 6v12M14 6v12M17 6v12M20 6v12"/></svg>Code-barres</button>
        <button class="f-tool" data-action="food-quick"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M13 3L5 14h6l-1 7 8-11h-6z"/></svg>Ajout rapide</button>
        <button class="f-tool" data-action="food-custom"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>Créer</button>
      </div>
      <div class="seg2 mt12 f-tabs" data-seg="ftab" data-i="${['rec', 'fav', 'mine'].indexOf(fAdd.tab)}" style="--n:3">
        <button class="seg-btn ${fAdd.tab === 'rec' ? 'on' : ''}" data-action="food-tab" data-v="rec">Récents</button>
        <button class="seg-btn ${fAdd.tab === 'fav' ? 'on' : ''}" data-action="food-tab" data-v="fav">Favoris</button>
        <button class="seg-btn ${fAdd.tab === 'mine' ? 'on' : ''}" data-action="food-tab" data-v="mine">Mes aliments</button>
      </div>
      <ul class="f-res" id="f-res"></ul>`);
    syncSegs();
    const q = document.getElementById('f-q'); if (q) q.focus();
    foodResults();
    if (!Food.ready()) Food.load().then(foodResults).catch(() => { const r = document.getElementById('f-res'); if (r) r.innerHTML = '<li class="muted fs13 f-empty">Base d’aliments indisponible hors-ligne au premier lancement. Reconnecte-toi une fois, elle sera ensuite gardée.</li>'; });
  }
  const resRow = (x, i) => { const p = x.per; return `<li style="--i:${Math.min(i, 12)}"><button class="f-it" data-action="food-pick" data-id="${esc(x.id)}">
    <span class="f-it-n">${esc(x.name)}</span>
    <span class="f-it-m num">${p.kcal != null ? kc(p.kcal) : '?'} kcal · P ${g1(p.p)} · G ${g1(p.c)} · L ${g1(p.f)} <i>/100 g${x.src && x.src !== 'ciqual' ? ' · ' + SRC_LABEL[x.src] : ''}</i></span></button></li>`; };
  let expressLines = [];
  function foodResults() {
    const box = document.getElementById('f-res'); if (!box || !fAdd) return;
    const q = (document.getElementById('f-q') || {}).value || '';
    const tabs = document.querySelector('.f-tabs'); if (tabs) tabs.hidden = !!q.trim();
    let items;
    if (q.trim()) {
      if (!Food.ready()) { box.innerHTML = '<li class="muted fs13 f-empty"><span class="f-spin"></span>Chargement de la table CIQUAL…</li>'; return; }
      items = Food.search(q, 40);
      const ex = Food.parseExpress(q).filter(l => l.food);
      expressLines = ex;
      if (ex.length) {
        const tk = ex.reduce((a, l) => a + Food.scale(l.food, l.g).kcal, 0);
        box.innerHTML = `<li class="f-express"><div class="eyebrow">Saisie express · ${ex.length} aliment${ex.length > 1 ? 's' : ''}</div>
          ${ex.map(l => `<div class="between fs13 mt6"><span>${esc(l.food.name.split(',').slice(0, 2).join(','))}</span><span class="num muted">${l.g} g · ${kc(Food.scale(l.food, l.g).kcal)} kcal</span></div>`).join('')}
          <button class="btn primary block mt10" data-action="food-express-add">Tout ajouter · ${kc(tk)} kcal</button>
          <p class="muted fs11 mt6">Sans unité, « 2 œufs » = 2 portions usuelles. Vérifie chaque ligne ; tu pourras corriger les quantités ensuite.</p></li>`;
        return;
      }
      if (!items.length) { box.innerHTML = `<li class="muted fs13 f-empty">Aucun aliment pour « ${esc(q)} ». Essaie un mot plus court, ou <button class="btn sm ghost" data-action="food-custom">crée-le</button>.</li>`; return; }
    } else {
      const F = S().food;
      const ids = fAdd.tab === 'fav' ? F.favs : fAdd.tab === 'mine' ? F.custom.map(c => c.id) : F.recents;
      items = ids.map(Food.byId).filter(Boolean);
      if (!items.length) {
        const msg = { rec: 'Tes aliments récents apparaîtront ici.', fav: 'Touche ☆ sur un aliment pour l’épingler ici.', mine: 'Crée tes aliments (recette, produit) ou scanne un code-barres.' }[fAdd.tab];
        box.innerHTML = `<li class="muted fs13 f-empty">${msg}${fAdd.tab === 'rec' && !Food.ready() ? '' : ''}</li>`; return;
      }
    }
    box.innerHTML = items.map(resRow).join('');
  }

  function openFoodQty(o) {
    fq = Object.assign({ k: fdKey() }, o);
    const f = fq.food; const por = Food.portions(f);
    const g = fq.g || (por.length ? por[0][1] : 100);
    const isEdit = !!fq.entryId; const fav = S().food.favs.includes(f.id);
    const chips = por.map(([l, gg]) => [l, gg]).concat([[`${50} g`, 50], ['100 g', 100], ['150 g', 150], ['200 g', 200]])
      .filter((c, i, arr) => arr.findIndex(z => z[1] === c[1]) === i).slice(0, 7);
    openSheet(`<div class="grab"></div>
      <div class="between" style="align-items:flex-start"><div><h2 class="f-qname">${esc(f.name)}</h2>
        <p class="muted fs12">${esc(f.grp || '')}${f.src ? ' · ' + SRC_LABEL[f.src] : ''}${f.src === 'type' ? ' · vérifie ton étiquette' : ''}</p></div>
        ${f.id ? `<button class="f-star ${fav ? 'on' : ''}" data-action="food-fav" aria-label="Favori">${fav ? '★' : '☆'}</button>` : ''}</div>
      <div class="f-qty mt12">
        <button class="f-stp" data-action="food-step" data-v="-10" aria-label="Moins 10 g">−</button>
        <label class="f-g"><input id="f-g" data-fin="grams" class="num" inputmode="decimal" value="${g}" aria-label="Quantité en grammes"><span>g</span></label>
        <button class="f-stp" data-action="food-step" data-v="10" aria-label="Plus 10 g">+</button>
      </div>
      <div class="eq-ruler" data-g="${g}" aria-hidden="true"></div><div class="f-por wrap mt10">${chips.map(([l, gg]) => `<button class="chip ghost ${gg === g ? 'on' : ''}" data-action="food-portion" data-g="${gg}">${esc(l)}${/ g$/.test(l) ? '' : ` · ${gg} g`}</button>`).join('')}</div>
      <div id="f-prev" class="f-prev mt12">${foodPrev(f, g)}</div>
      <div class="seg2 mt14" data-seg="fmeal" data-i="${Food.MEALS.findIndex(m => m[0] === fq.meal)}" style="--n:4">
        ${Food.MEALS.map(([m, n]) => `<button class="seg-btn ${m === fq.meal ? 'on' : ''}" data-action="food-meal" data-v="${m}">${n.replace('Petit-déjeuner', 'Matin').replace('Collations', 'Collation')}</button>`).join('')}
      </div>
      <button class="btn primary block mt16" data-action="food-qty-save">${isEdit ? 'Enregistrer' : 'Ajouter'}</button>
      ${isEdit ? '<button class="btn danger block mt8" data-action="food-del">Retirer du journal</button>' : '<button class="btn ghost block mt8" data-action="food-back">Retour à la recherche</button>'}`);
    syncSegs();
  }
  function foodPrev(f, g) {
    const v = Food.scale(f, g); const kcal = v.p * 4 + v.c * 4 + v.f * 9 || 1;
    const pl = Food.plan(); const share = !(pl.missing && pl.missing.length) && pl.kcal ? Math.round(v.kcal / pl.kcal * 100) : null;
    return `<div class="between"><span class="big-num sm num">${kc(v.kcal)}<span class="u"> kcal</span></span>${share != null ? `<span class="muted fs12">${share} % de ta journée</span>` : ''}</div>
      <div class="f-split mt8"><i class="p" style="flex:${(v.p * 4 / kcal).toFixed(3)}"></i><i class="c" style="flex:${(v.c * 4 / kcal).toFixed(3)}"></i><i class="f" style="flex:${(v.f * 9 / kcal).toFixed(3)}"></i></div>
      <div class="f-split-l fs12 mt6 num"><span><b>${g1(v.p)} g</b> prot.</span><span><b>${g1(v.c)} g</b> gluc.</span><span><b>${g1(v.f)} g</b> lip.</span></div>
      <p class="muted fs11 mt6 num">Fibres ${g1(v.fib)} g · sucres ${g1(v.sug)} g${f.per.kcal == null ? ' · énergie inconnue pour ce produit' : ''}</p>`;
  }
  function fqGrams() { const v = num((document.getElementById('f-g') || {}).value); return v != null && v >= 0 && v <= 3000 ? v : null; }
  function fqRefresh() {
    const g = fqGrams(); const box = document.getElementById('f-prev'); if (!box || !fq) return;
    if (g != null) box.innerHTML = foodPrev(fq.food, g);
    const ruler=document.querySelector('.eq-ruler');
    if(ruler&&!reducedMotion())ruler.animate([{backgroundPositionX:g>=Number(ruler.dataset.g||0)?'-8px':'8px'},{backgroundPositionX:'0px'}],{duration:140});
    if(ruler)ruler.dataset.g=g;
    document.querySelectorAll('.f-por .chip').forEach(c => c.classList.toggle('on', +c.dataset.g === g));
  }
  async function foodQtySave() {
    const g = fqGrams(); if (!g) { toast('Indique une quantité en grammes.'); return; }
    const e = Food.entryFrom(fq.food, g, fq.meal);
    if (fq.entryId) await Food.update(fq.k, fq.entryId, e);
    else { const ne = await Food.add(fq.k, e); fxFresh = ne.id; }
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) {}
    const name = fq.food.name.split(',')[0];
    const wasEdit = !!fq.entryId; fq = null; closeSheet(); render(); setTimeout(() => { fxFresh = null; }, 1200);
    toast(wasEdit ? 'Modifié.' : `${name} ajouté · ${kc(e.kcal)} kcal`);
  }
  // Une entrée du journal → feuille de quantité (aliment retrouvé, ou reconstruit depuis l'entrée).
  function openFoodEntry(id) {
    const k = fdKey(); const e = Food.list(k).find(x => x.id === id); if (!e) return;
    if (!e.g) { openFoodQuick(e); return; }
    let f = Food.byId(e.fid);
    if (!f) { const r = 100 / e.g; f = { id: null, name: e.name, grp: '', per: { kcal: e.kcal * r, p: e.p * r, c: e.c * r, f: e.f * r, fib: (e.fib || 0) * r, sug: 0 } }; }
    openFoodQty({ food: f, meal: e.meal, entryId: e.id, g: e.g, k });
  }

  // Ajout rapide : calories et macros sans aliment (resto, plat inconnu). Éditable ensuite.
  let fQuickEdit = null;
  function openFoodQuick(e) {
    fQuickEdit = e || null; const meal = e ? e.meal : (fAdd && fAdd.meal) || Food.mealNow();
    openSheet(`<div class="grab"></div><h2>${e ? 'Modifier' : 'Ajout rapide'}</h2>
      <p class="muted lead">Pour un plat dont tu ne connais que l’ordre de grandeur. Seules les calories sont requises.</p>
      <label class="field"><span>Nom</span><input id="fq-n" value="${esc(e ? e.name : '')}" placeholder="ex. Restaurant, burger"></label>
      <div class="row mt10"><label class="field grow"><span>Calories</span><input id="fq-k" class="num" inputmode="numeric" value="${e ? e.kcal : ''}" placeholder="kcal"></label>
        <label class="field grow"><span>Protéines</span><input id="fq-p" class="num" inputmode="decimal" value="${e && e.p ? e.p : ''}" placeholder="g"></label></div>
      <div class="row mt10"><label class="field grow"><span>Glucides</span><input id="fq-c" class="num" inputmode="decimal" value="${e && e.c ? e.c : ''}" placeholder="g"></label>
        <label class="field grow"><span>Lipides</span><input id="fq-f" class="num" inputmode="decimal" value="${e && e.f ? e.f : ''}" placeholder="g"></label></div>
      <input type="hidden" id="fq-m" value="${meal}">
      <button class="btn primary block mt16" data-action="food-quick-save">${e ? 'Enregistrer' : 'Ajouter'}</button>
      ${e ? '<button class="btn danger block mt8" data-action="food-del-quick">Retirer du journal</button>' : ''}`);
  }
  async function foodQuickSave() {
    const v = (id) => num((document.getElementById(id) || {}).value);
    const kcal = v('fq-k'); if (kcal == null || kcal < 0 || kcal > 5000) { toast('Indique les calories (0 à 5 000).'); return; }
    const o = { meal: document.getElementById('fq-m').value, fid: null, name: document.getElementById('fq-n').value.trim() || 'Ajout rapide', g: 0,
      kcal: Math.round(kcal), p: v('fq-p') || 0, c: v('fq-c') || 0, f: v('fq-f') || 0, fib: 0 };
    const k = fdKey();
    if (fQuickEdit) await Food.update(k, fQuickEdit.id, o); else fxFresh = (await Food.add(k, o)).id;
    fQuickEdit = null; closeSheet(); render(); setTimeout(() => { fxFresh = null; }, 1200); toast('Enregistré.');
  }

  // Aliment personnel (étiquette, recette maison) : valeurs pour 100 g + portion facultative.
  function openFoodCustom(pre) {
    pre = pre || {};
    const p = pre.per || {};
    openSheet(`<div class="grab"></div><h2>${pre.src === 'off' ? 'Vérifier le produit' : 'Créer un aliment'}</h2>
      <p class="muted lead">${pre.src === 'off' ? 'Valeurs reçues d’Open Food Facts (base collaborative) : vérifie-les avec l’étiquette avant d’enregistrer.' : 'Recopie l’étiquette (valeurs pour 100 g). Pour une recette maison : additionne les ingrédients et divise par le poids cuit total.'}</p>
      <label class="field"><span>Nom</span><input id="fc-n" value="${esc(pre.name || '')}" placeholder="ex. Granola maison"></label>
      <div class="row mt10"><label class="field grow"><span>kcal / 100 g</span><input id="fc-k" class="num" inputmode="decimal" value="${p.kcal ?? ''}"></label>
        <label class="field grow"><span>Protéines</span><input id="fc-p" class="num" inputmode="decimal" value="${p.p ?? ''}"></label></div>
      <div class="row mt10"><label class="field grow"><span>Glucides</span><input id="fc-c" class="num" inputmode="decimal" value="${p.c ?? ''}"></label>
        <label class="field grow"><span>Lipides</span><input id="fc-f" class="num" inputmode="decimal" value="${p.f ?? ''}"></label></div>
      <div class="row mt10"><label class="field grow"><span>Fibres</span><input id="fc-fib" class="num" inputmode="decimal" value="${p.fib ?? ''}"></label>
        <label class="field grow"><span>Portion (g) · facultatif</span><input id="fc-por" class="num" inputmode="numeric" value="${pre.portionG || ''}"></label></div>
      <input type="hidden" id="fc-id" value="${esc(pre.id || '')}"><input type="hidden" id="fc-ean" value="${esc(pre.ean || '')}"><input type="hidden" id="fc-src" value="${esc(pre.src || 'user')}">
      <button class="btn primary block mt16" data-action="food-custom-save">Enregistrer et choisir la quantité</button>`);
  }
  async function foodCustomSave() {
    const v = (id) => num((document.getElementById(id) || {}).value);
    const name = document.getElementById('fc-n').value.trim(); const kcal = v('fc-k');
    if (!name) { toast('Donne un nom à l’aliment.'); return; }
    if (kcal == null || kcal < 0 || kcal > 950) { toast('kcal pour 100 g : entre 0 et 950.'); return; }
    const p = v('fc-p') || 0, c = v('fc-c') || 0, f = v('fc-f') || 0;
    if (p + c + f > 101) { toast('Protéines + glucides + lipides dépassent 100 g pour 100 g.'); return; }
    const src = document.getElementById('fc-src').value; const ean = document.getElementById('fc-ean').value;
    const food = { id: document.getElementById('fc-id').value || 'u' + Date.now(), name, grp: src === 'off' ? 'Open Food Facts' : 'mes aliments', src, ean: ean || undefined,
      per: { kcal, p, c, f, fib: v('fc-fib') || 0, sug: null }, portionG: v('fc-por') || 0, portionLabel: '1 portion' };
    await Food.saveCustom(food);
    openFoodQty({ food, meal: (fAdd && fAdd.meal) || Food.mealNow() });
  }

  // Code-barres : saisie des chiffres (marche partout) ; caméra si le navigateur sait lire les codes (pas Safari iOS).
  let scanStop = null;
  function openFoodBarcode() {
    const canScan = 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    openSheet(`<div class="grab"></div><h2>Code-barres</h2>
      <p class="muted lead">Le numéro sous le code-barres (8 ou 13 chiffres). Seul ce numéro est envoyé à Open Food Facts, une base collaborative : rien d’autre ne quitte ton téléphone.</p>
      ${canScan ? '<div class="f-cam" id="f-cam" hidden><video id="f-vid" playsinline muted></video><i class="f-scanline"></i></div><button class="btn steel block mt8" data-action="food-scan">Scanner avec la caméra</button>' : ''}
      <label class="field mt12"><span>Numéro EAN</span><input id="f-ean" class="num" inputmode="numeric" placeholder="ex. 3017620422003" autocomplete="off"></label>
      <button class="btn primary block mt12" data-action="food-ean-go">Chercher le produit</button>
      ${canScan ? '' : '<p class="muted fs12 mt10">Sur iPhone, Safari ne sait pas encore lire un code-barres depuis une page web : tape les chiffres, c’est fiable et rapide.</p>'}`);
    const i = document.getElementById('f-ean'); if (i && !canScan) i.focus();
  }
  async function foodScan() {
    const cam = document.getElementById('f-cam'), vid = document.getElementById('f-vid'); if (!cam || !vid) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      cam.hidden = false; vid.srcObject = stream; await vid.play();
      const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
      let alive = true; scanStop = () => { alive = false; stream.getTracks().forEach(t => t.stop()); };
      const tick = async () => {
        if (!alive || !document.getElementById('f-vid')) { scanStop && scanStop(); return; }
        try { const r = await det.detect(vid); if (r && r[0]) { scanStop(); document.getElementById('f-ean').value = r[0].rawValue; foodEanGo(); return; } } catch (err) {}
        setTimeout(tick, 250);
      };
      tick();
    } catch (err) { toast('Caméra indisponible : tape le numéro.'); }
  }
  async function foodEanGo() {
    const code = ((document.getElementById('f-ean') || {}).value || '').replace(/\D/g, '');
    if (!Food.validEan(code)) { toast('8 ou 13 chiffres attendus.'); return; }
    const btn = document.querySelector('[data-action="food-ean-go"]'); if (btn) { btn.disabled = true; btn.textContent = 'Recherche…'; }
    const r = await Food.offLookup(code);
    if (r.error) {
      if (btn) { btn.disabled = false; btn.textContent = 'Chercher le produit'; }
      toast(r.error === 'network' ? 'Pas de connexion : réessaie, ou crée l’aliment à la main.' : r.error === 'notfound' ? 'Produit inconnu d’Open Food Facts : crée-le à la main.' : 'Numéro invalide.');
      if (r.error === 'notfound') openFoodCustom({ ean: code, src: 'user' });
      return;
    }
    if (r.cached) { openFoodQty({ food: r.food, meal: (fAdd && fAdd.meal) || Food.mealNow() }); return; }
    openFoodCustom(r.food); // vérification obligatoire des valeurs avant enregistrement
  }

  // Pas du jour : saisie + estimation en direct.
  function openFoodSteps() {
    const k = fdKey(); const d = Energy.day(k);
    openSheet(`<div class="grab"></div><h2>Pas · ${esc(DAY_LABEL(k))}</h2>
      <p class="muted lead">Le chiffre de ton téléphone ou de ta montre (app Santé). L’import par Raccourci remplit aussi ce champ.</p>
      <label class="field"><span>Nombre de pas</span><input id="f-steps" data-fin="steps" class="num" inputmode="numeric" value="${d.steps || ''}" placeholder="ex. 8 500"></label>
      <div id="f-steps-est" class="tgt mt12">${stepsEst(d.steps)}</div>
      <button class="btn primary block mt16" data-action="food-steps-save">Enregistrer</button>`);
    const i = document.getElementById('f-steps'); if (i) i.focus();
  }
  function stepsEst(n) {
    const kg = Energy.lastWeight(); const e = Energy.stepsKcal(n, kg);
    if (!e) return '<p class="muted fs12">Estimation : longueur de pas ≈ 41,5 % de ta taille, coût net de la marche ≈ 0,55 kcal par kg et par km.</p>';
    return `<p class="fs13"><b class="num">${fmt1(Math.round(e.km * 10) / 10)} km · ≈ ${kc(e.kcal)} kcal</b> en plus du métabolisme</p>
      <p class="muted fs12 mt4">Longueur de pas estimée d’après ta taille${e.assumedHeight ? ' (taille inconnue : 1,75 m supposé)' : ''} — la vraie peut varier de ±15 %. Coût net de la marche ≈ 0,55 kcal/kg/km (mesuré ~0,75 brut, moins le repos).</p>`;
  }

  // Plan : objectif, rythme, protéines, lipides — aperçu en direct.
  function openFoodPlan() {
    const p = S().settings.profile || {}; const st = Energy.settings(); const o = S().settings.nutrition || {};
    const t = Energy.target(); if (t.missing && t.missing.length) return;
    const goal = p.goal || 'maintien'; const kg = t.bmr.kg;
    const rateRow = (r) => { const d = Math.min(t.base * 0.25, kg * r / 100 * Energy.KCAL_PER_KG / 7); return `<button class="onb-pick ${+st.rate === r ? 'on' : ''}" data-action="food-rate" data-v="${r}"><b>−${fmt1(r)} %/sem · ${fmt1(Math.round(kg * r / 100 * 100) / 100)} kg</b><span>déficit ≈ ${kc(Energy.r50(d))} kcal/j${d > 500 ? ' · au-delà de ~500 kcal/j, garder le muscle devient plus dur' : ''}${r === 0.5 ? ' · le plus sûr pour garder le muscle' : r === 1 ? ' · rapide, perte de muscle plus probable' : r === 0.25 ? ' · très doux, si déjà sec' : ''}</span></button>`; };
    openSheet(`<div class="grab"></div><h2>Mon plan</h2>
      <div class="eyebrow mb8">Objectif</div>
      <div class="onb-list">${[['seche', 'Sèche / perte de poids', 'Perdre du gras en gardant le muscle'], ['maintien', 'Maintien', 'Manger à ta dépense'], ['recomp', 'Recomposition', 'Léger déficit, entraînement lourd'], ['masse', 'Prise de masse', 'Léger surplus : +5 à +10 %']]
        .map(([v, l, d]) => `<button class="onb-pick ${goal === v ? 'on' : ''}" data-action="food-goal" data-v="${v}"><b>${l}</b><span>${d}</span></button>`).join('')}</div>
      ${goal === 'seche' ? `<div class="eyebrow mt16 mb8">Rythme</div><div class="onb-list">${[0.25, 0.5, 0.75, 1].map(rateRow).join('')}</div>
        <p class="muted fs12 mt6">Repère des études sur athlètes : 0,5 à 1 % du poids par semaine. Déficit plafonné à 25 % de la maintenance, cible jamais sous le métabolisme de repos.</p>` : ''}
      <div class="eyebrow mt16 mb8">Macros</div>
      <label class="field"><span>Protéines · <b class="num" id="fp-pv">${o.protGkg ? fmt1(o.protGkg) + ' g/kg' : 'auto'}</b></span><input type="range" min="1.4" max="3" step="0.1" value="${o.protGkg || Math.round(t.protein.target / kg * 10) / 10}" data-fin="prot" id="fp-p"></label>
      <label class="field mt10"><span>Lipides · <b class="num" id="fp-fv">${o.fatPct ? o.fatPct + ' % de l’énergie' : 'auto'}</b></span><input type="range" min="20" max="40" step="1" value="${o.fatPct || (goal === 'seche' ? 25 : 30)}" data-fin="fat" id="fp-f"></label>
      <div id="fp-prev" class="mt12">${planPrev()}</div>
      <details class="why mt14"><summary>D’où viennent ces chiffres</summary>
        <p class="fs12 mt8"><b>Protéines</b> : 1,6 à 2,2 g/kg suffisent pour la majorité (méta-analyse Morton 2018 : bénéfice plafonnant vers 1,6 g/kg). En sèche, on monte à 1,8–2,2 g/kg ; si ta masse grasse est connue, 2,3–3,1 g/kg de masse maigre (Helms 2014, revue narrative chez des athlètes secs).</p>
        <p class="fs12 mt6"><b>Lipides</b> : 25 à 30 % de l’énergie, jamais moins de 0,6 g/kg. Sous ~20 %, une méta-analyse de 6 essais (Whittaker 2021) observe une testostérone un peu plus basse chez l’homme ; l’effet est modeste et discuté.</p>
        <p class="fs12 mt6"><b>Glucides</b> : le reste. C’est le carburant des séances ; aucune quantité « optimale » n’est établie pour la composition corporelle.</p>
        <p class="fs12 mt6"><b>Répartition</b> : ~0,4 g/kg de protéines sur au moins 4 repas (Schoenfeld & Aragon 2018) est un repère, pas un plafond. Un essai de 2023 (Trommelen) montre qu’un repas de 100 g stimule la synthèse musculaire plus fort et plus longtemps (> 12 h) qu’un repas de 25 g : l’idée qu’au-delà de ~25–30 g « c’est perdu » ne tient pas. Le total du jour compte d’abord ; la répartition est un réglage fin.</p>
        <p class="fs12 mt6"><b>Taille du déficit</b> : une méta-analyse (Murphy & Koehler 2022) trouve qu’au-delà d’environ 500 kcal/j de déficit, les gains de masse maigre à l’entraînement disparaissent, alors que la force progresse encore. Le seuil exact est contesté (relecture critique des mêmes données) ; la direction, elle, fait consensus : plus le déficit est grand, plus garder le muscle est difficile.</p>
        <p class="fs12 mt6"><b>Pause de régime</b> : 1 à 2 semaines à la maintenance. Chez des pratiquants entraînés (essai ICECAP, Peos 2021), elle n’a pas fait perdre plus de gras ni gardé plus de muscle, mais la faim et l’irritabilité ont baissé. À voir comme un outil pour tenir, pas comme une accélération.</p></details>
      <div class="eyebrow mt16 mb8">Mode de suivi</div>
      <div class="onb-list">${[['complet', 'Complet', 'Calories, macros, dépense et déficit.'], ['proteines', 'Protéines d’abord', 'Seules les protéines sont affichées ; le reste est calculé sans être montré.'], ['pause', 'Pause', 'Plus rien à noter. Historique gardé, reprise en un geste.']]
        .map(([v, l, d]) => `<button class="onb-pick ${Food.mode() === v ? 'on' : ''}" data-action="food-mode" data-v="${v}"><b>${l}</b><span>${d}</span></button>`).join('')}</div>
      <button class="btn ghost block mt12" data-action="food-plan-reset">Revenir aux réglages automatiques</button>
      <button class="btn primary block mt8" data-action="close-sheet">Terminé</button>`);
  }
  function planPrev() {
    const pl = Food.plan(); if (pl.missing && pl.missing.length) return '';
    const kE = (g, f) => Math.round(g * f / pl.kcal * 100);
    return `<div class="card pad"><div class="between"><span class="big-num sm num">${kc(pl.kcal)}<span class="u"> kcal/j</span></span><span class="muted fs12">${esc(pl.protHow)}</span></div>
      <div class="f-split mt8"><i class="p" style="flex:${pl.p * 4}"></i><i class="c" style="flex:${pl.c * 4}"></i><i class="f" style="flex:${pl.f * 9}"></i></div>
      <div class="f-split-l fs12 mt6 num"><span><b>${pl.p} g</b> prot. <i>${kE(pl.p, 4)} %</i></span><span><b>${pl.c} g</b> gluc. <i>${kE(pl.c, 4)} %</i></span><span><b>${pl.f} g</b> lip. <i>${kE(pl.f, 9)} %</i></span></div>
      ${pl.warn.map(w => `<p class="chip warn mt8">${esc(w)}</p>`).join('')}</div>`;
  }

  // Explication du calcul de dépense + choix de la source et de l'intensité.
  function openFoodBurnInfo() {
    const st = Energy.settings(); const b = Energy.bmr();
    openSheet(`<div class="grab"></div><h2>Comment ta dépense est calculée</h2>
      <p class="muted lead">Une seule source pour l’activité, sinon les séances seraient comptées deux fois.</p>
      <div class="onb-list">
        <button class="onb-pick ${st.source === 'detail' ? 'on' : ''}" data-action="food-src" data-v="detail"><b>Pas + séances (recommandé)</b><span>Métabolisme + digestion + tes pas + tes séances enregistrées. Varie chaque jour.</span></button>
        <button class="onb-pick ${st.source === 'tracked' ? 'on' : ''}" data-action="food-src" data-v="tracked"><b>Énergie active de Santé</b><span>Le chiffre de ta montre, importé par le Raccourci. Les montres surestiment souvent la dépense.</span></button>
        <button class="onb-pick ${st.source === 'factor' ? 'on' : ''}" data-action="food-src" data-v="factor"><b>Facteur d’activité</b><span>Un multiplicateur fixe (×${fmt1(st.activity)}). Simple, le moins précis.</span></button>
      </div>
      <div class="eyebrow mt16 mb8">Intensité de tes séances</div>
      <div class="onb-list">${Energy.METS.map(([m, l, d]) => `<button class="onb-pick ${+st.met === m ? 'on' : ''}" data-action="food-met" data-v="${m}"><b>${l} · ${fmt1(m)} MET</b><span>${d}</span></button>`).join('')}</div>
      <div class="tgt mt14 fs12">
        <p><b>Métabolisme de repos</b> : Mifflin-St Jeor${b.value ? ` = ${kc(b.value)} kcal` : ''}. Erreur de plus de 10 % pour environ une personne sur trois.</p>
        <p class="mt6"><b>Digestion</b> : ≈ 10 % de ce que tu manges (protéines 20–30 %, glucides 5–10 %, lipides 0–3 %).</p>
        <p class="mt6"><b>Séance</b> : (MET − 1) × poids × durée. On retire 1 MET car le repos est déjà compté dans le métabolisme. Valeurs MET du Compendium 2024 (3,5 à 6 pour la musculation). L’« afterburn » (EPOC) ajoute quelques dizaines de kcal seulement : non compté.</p>
        <p class="mt6"><b>Pas</b> : distance = pas × 41,5 % de ta taille ; 0,55 kcal/kg/km net.</p>
        <p class="mt6"><b>Pourquoi ta cible ne bouge pas chaque jour</b> : elle repose sur ta moyenne de la semaine. « Regagner » les calories d’une séance jour par jour amplifie l’erreur des estimations ; le bilan hebdomadaire et la courbe de poids tranchent.</p>
      </div>
      <button class="btn primary block mt16" data-action="close-sheet">Terminé</button>`);
  }

  async function foodAction(a, el) {
    const k = fdKey();
    switch (a) {
      case 'food-day': { const d = +el.dataset.d; const nk = Energy.key(new Date(k + 'T12:00').getTime() + d * 864e5); if (nk > Energy.key()) return true; foodDay = nk === Energy.key() ? null : nk; enterDir = d; render(true, true); return true; }
      case 'food-add': openFoodAdd(el.dataset.meal); return true;
      case 'food-tab': { fAdd.tab = el.dataset.v; const sg = document.querySelector('.f-tabs'); if (sg) { sg.dataset.i = ['rec', 'fav', 'mine'].indexOf(fAdd.tab); sg.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('on', b === el)); syncSegs(); } foodResults(); return true; }
      case 'food-pick': { const f = Food.byId(el.dataset.id); if (f) openFoodQty({ food: f, meal: fAdd ? fAdd.meal : Food.mealNow() }); return true; }
      case 'food-back': openFoodAdd(fq ? fq.meal : undefined); return true;
      case 'food-entry': openFoodEntry(+el.dataset.id); return true;
      case 'food-step': { const i = document.getElementById('f-g'); const v = Math.max(0, (fqGrams() || 0) + +el.dataset.v); i.value = v; fqRefresh(); return true; }
      case 'food-portion': { document.getElementById('f-g').value = el.dataset.g; fqRefresh(); return true; }
      case 'food-meal': { fq.meal = el.dataset.v; const sg2 = el.parentElement; sg2.dataset.i = Food.MEALS.findIndex(m => m[0] === fq.meal); sg2.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('on', b === el)); syncSegs(); return true; }
      case 'food-qty-save': await foodQtySave(); return true;
      case 'food-del': case 'food-del-quick': {
        const id = a === 'food-del' ? fq.entryId : fQuickEdit.id; const kk = a === 'food-del' ? fq.k : k;
        await Food.remove(kk, id); fq = null; fQuickEdit = null; closeSheet(); render(); toast('Retiré du journal.'); return true;
      }
      case 'food-fav': { const on = await Food.toggleFav(fq.food.id); el.classList.toggle('on', on); el.textContent = on ? '★' : '☆'; toast(on ? 'Ajouté aux favoris.' : 'Retiré des favoris.'); return true; }
      case 'food-copy': { const yk = Energy.key(new Date(k + 'T12:00').getTime() - 864e5); const n = await Food.copyMeal(yk, k, el.dataset.meal); render(); toast(`${n} aliment${n > 1 ? 's' : ''} recopié${n > 1 ? 's' : ''}.`); return true; }
      case 'food-quick': openFoodQuick(); return true;
      case 'food-quick-save': await foodQuickSave(); return true;
      case 'food-custom': openFoodCustom(); return true;
      case 'food-custom-save': await foodCustomSave(); return true;
      case 'food-barcode': openFoodBarcode(); return true;
      case 'food-scan': await foodScan(); return true;
      case 'food-ean-go': await foodEanGo(); return true;
      case 'food-steps': openFoodSteps(); return true;
      case 'food-steps-save': {
        const n = num(document.getElementById('f-steps').value.replace(/[\s  ]/g, ''));
        if (n == null || n < 0 || n > 150000) { toast('Entre 0 et 150 000 pas.'); return true; }
        await Energy.ingest({ date: k, steps: n, source: 'manuel' }); closeSheet(); render(); toast('Pas enregistrés.'); return true;
      }
      case 'food-plan': openFoodPlan(); return true;
      case 'food-goal': { S().settings.profile = S().settings.profile || {}; S().settings.profile.goal = el.dataset.v; await Store.saveSettings(); render(); openFoodPlan(); return true; }
      case 'food-rate': { S().settings.energy = Object.assign(Energy.settings(), { rate: +el.dataset.v }); await Store.saveSettings(); render(); openFoodPlan(); return true; }
      case 'food-plan-reset': { const pr = Food.prefs(); S().settings.nutrition = { mode: pr.mode, motive: pr.motive }; await Store.saveSettings(); render(); openFoodPlan(); return true; }
      case 'food-motive': {
        const v = el.dataset.v; const pr = Food.prefs(); pr.motive = v; await Store.saveSettings();
        if (v === 'silhouette') { render(); openSheet(`<div class="grab"></div><h2>Un conseil, pas une règle</h2>
          <p class="muted lead">Chez les personnes qui comptent leurs calories pour leur silhouette, les études observent plus souvent une préoccupation excessive pour la nourriture (lien, pas causalité prouvée). Le mode « protéines d’abord » garde l’essentiel pour la musculation sans afficher les calories.</p>
          <button class="btn primary block mt12" data-action="food-mode" data-v="proteines">Essayer « protéines d’abord »</button>
          <button class="btn ghost block mt8" data-action="close-sheet">Garder le suivi complet</button>`); return true; }
        render(); return true;
      }
      case 'food-mode': { Food.prefs().mode = el.dataset.v; await Store.saveSettings(); closeSheet(); render(true, true); toast({ complet: 'Suivi complet.', proteines: 'Mode protéines d’abord.', pause: 'Suivi en pause. Ton historique est gardé.' }[el.dataset.v]); return true; }
      case 'food-checkin-ok': { await Energy.acceptCheckin(+el.dataset.v); render(); toast(`Cible : ${kc(+el.dataset.v)} kcal jusqu’au prochain bilan.`); return true; }
      case 'food-checkin-keep': { const c = Energy.checkin(); await Energy.acceptCheckin(c.cur); render(); toast('Cible gardée.'); return true; }
      case 'food-break': { await Energy.startBreak(14); render(); toast('Pause de régime : 2 semaines à la maintenance.'); return true; }
      case 'food-break-end': { await Energy.endBreak(); render(); toast('Déficit repris.'); return true; }
      case 'food-recipe': {
        const m = el.dataset.meal; const items = Food.list(k).filter(e => e.meal === m); const g = items.reduce((a, e) => a + (e.g || 0), 0);
        openSheet(`<div class="grab"></div><h2>Enregistrer en recette</h2>
          <p class="muted lead">${items.length} ingrédients, ${kc(Food.totals(k, m).kcal)} kcal. Tu pourras l’ajouter ensuite en un geste, entière ou en partie.</p>
          <label class="field"><span>Nom</span><input id="fr-n" placeholder="ex. Bowl poulet riz"></label>
          <label class="field mt10"><span>Poids final (g) · cuit, si différent de ${kc(g)} g</span><input id="fr-g" class="num" inputmode="numeric" placeholder="${g}"></label>
          <p class="muted fs12 mt6">La cuisson change le poids (eau), pas les calories : avec le poids cuit, une part pesée dans l’assiette sera juste.</p>
          <input type="hidden" id="fr-m" value="${m}">
          <button class="btn primary block mt16" data-action="food-recipe-save">Enregistrer</button>`);
        return true;
      }
      case 'food-recipe-save': {
        const name = document.getElementById('fr-n').value.trim(); if (!name) { toast('Donne un nom à la recette.'); return true; }
        const fg = num(document.getElementById('fr-g').value);
        const f = await Food.saveRecipe(k, document.getElementById('fr-m').value, name, fg);
        closeSheet(); toast(f ? `Recette « ${name} » enregistrée.` : 'Recette vide.'); return true;
      }
      case 'food-express-add': {
        const meal = fAdd ? fAdd.meal : Food.mealNow(); let tk = 0;
        for (const l of expressLines) { const e = Food.entryFrom(l.food, l.g, meal); tk += e.kcal; fxFresh = (await Food.add(k, e)).id; }
        const n = expressLines.length; expressLines = []; closeSheet(); render(); setTimeout(() => { fxFresh = null; }, 1200);
        toast(`${n} aliment${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''} · ${kc(tk)} kcal`); return true;
      }
      case 'food-burn-info': openFoodBurnInfo(); return true;
      case 'food-src': { S().settings.energy = Object.assign(Energy.settings(), { source: el.dataset.v }); await Store.saveSettings(); render(); if (document.getElementById('sheet')) openFoodBurnInfo(); return true; }
      case 'food-met': { S().settings.energy = Object.assign(Energy.settings(), { met: +el.dataset.v }); await Store.saveSettings(); render(); openFoodBurnInfo(); return true; }
    }
    return false;
  }
  let planSaveT = null;
  function foodInput(e) {
    const t = e.target, f = t.dataset.fin;
    if (f === 'search') foodResults();
    else if (f === 'grams') fqRefresh();
    else if (f === 'steps') { const b = document.getElementById('f-steps-est'); if (b) b.innerHTML = stepsEst(num(t.value.replace(/[\s  ]/g, ''))); }
    else if (f === 'prot' || f === 'fat') {
      const o = S().settings.nutrition = S().settings.nutrition || {};
      if (f === 'prot') { o.protGkg = +t.value; document.getElementById('fp-pv').textContent = fmt1(o.protGkg) + ' g/kg'; }
      else { o.fatPct = +t.value; document.getElementById('fp-fv').textContent = o.fatPct + ' % de l’énergie'; }
      const pv = document.getElementById('fp-prev'); if (pv) pv.innerHTML = planPrev();
      clearTimeout(planSaveT); planSaveT = setTimeout(async () => { await Store.saveSettings(); if (route === 'food') render(); }, 350);
    }
  }

  function viewProgress() {
    const days = Logic.regularityDays(4);
    const today = new Date().toDateString();
    const weeks = [];
    for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
    const doneCount = days.filter(d => d.done).length;
    const perWeek = (doneCount / 4).toFixed(1);

    const prs = [];
    for (const sess of S().sessions) for (const e of (sess.entries || [])) for (const pr of (e.prs || [])) prs.push({ date: sess.date, name: e.resolvedName || (S().ex(e.exId)?.name), pr });
    prs.reverse();

    const exs = Logic.loggedExercises();
    const hist = S().sessions.slice().reverse().slice(0, 12);
    const cons = Logic.consistencyWeeks(8);
    const bs = Logic.bodyStats();
    const rc = Logic.rirCalibration();
    return `
    ${progressLead(exs,bs)}

    <div class="card pad">
      <div class="between"><div class="eyebrow">Régularité · 4 semaines</div><span class="chip ok num">${perWeek} / sem.</span></div>
      <div class="mt12">${weeks.map(w => `<div class="cal mb6">${w.map(d => `<div class="d ${d.done ? 'done' : ''} ${d.date.toDateString() === today ? 'today' : ''}"></div>`).join('')}</div>`).join('')}</div>
      <div class="cons">
        <div class="cons-band">${cons.weeks.map(w => `<span class="cpip ${w.trained ? 'on' : ''}"></span>`).join('')}</div>
        <div class="cons-msg">${cons.run > 0 ? `${cons.run} semaine${cons.run > 1 ? 's' : ''} active${cons.run > 1 ? 's' : ''} d’affilée` : 'Nouvelle semaine — la première séance relance la dynamique.'}</div>
      </div>
      <p class="muted fs12 mt10">${doneCount} séance${doneCount > 1 ? 's' : ''} sur 4 semaines. Une pause n’efface rien et ne casse aucun compteur — on lit la régularité réelle, sans pression.</p>
    </div>

    ${goalsSection()}

    <h2 class="h-sec">Corps</h2>
    <div class="card pad">
      <div class="between"><div class="eyebrow">Poids de corps</div><button class="btn ghost sm" data-action="body-add">+ Mesure</button></div>
      ${bs.count ? `
        <div class="row" style="align-items:baseline;gap:12px;margin-top:8px">
          <span class="big-num">${lastWeight() != null ? lastWeight() : '—'}<span class="u"> kg</span></span>
          ${bs.delta != null ? `<span class="delta ${weightTrend(bs.delta)}">${bs.delta > 0 ? '+' : ''}${bs.delta} kg${bs.spanDays ? ` · ${bs.spanDays} j` : ''}</span>` : ''}
        </div>
        ${bs.series.length > 1 ? `<div class="mt10">${sparkSVG(bs.series, 260, 60, 'var(--steel)')}</div>` : ''}
        ${Object.keys(bs.latest.measures || {}).length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px">${Object.entries(bs.latest.measures).map(([k, v]) => `<span class="chip ghost">${esc(k === 'taille' ? 'tour de taille' : k)} ${v} cm</span>`).join('')}</div>` : ''}
      ` : `<div class="empty pad14"><div class="big">Aucune mesure</div>Note ton poids pour suivre la tendance, utile en déficit.</div>`}
    </div>
    ${bodyComposition()}

    ${energySection()}

    ${rc.samples >= 3 ? `<h2 class="h-sec">Calibration RIR</h2>
    <div class="card pad">
      <div class="between"><div class="eyebrow">Précision de ton ressenti</div><span class="chip ${rc.bias >= 1.5 ? 'warn' : 'ok'} num">${rc.bias >= 1.5 ? 'à ajuster' : 'fiable'}</span></div>
      <p class="muted fs13 mt8">Sur tes ${rc.samples} séries menées à l’échec, tu annonçais en moyenne <b class="num">RIR ${rc.bias}</b>. ${rc.bias >= 1.5 ? `Tu surestimes tes reps en réserve d’environ ${Math.round(rc.bias)} — pousse un peu plus près de l’échec, surtout sur les isolations.` : 'Ton ressenti colle à la réalité — continue comme ça.'}</p>
    </div>` : ''}

    <h2 class="h-sec">Outils</h2>
    <div class="card pad"><div class="between"><div><div class="ex-title fs14">Calculateur 1RM &amp; %</div><div class="ex-meta">Estime ton max et la charge à chaque pourcentage.</div></div><button class="btn sm steel" data-action="one-rm">Ouvrir</button></div></div>

    <h2 class="h-sec">Progression par exercice</h2>
    ${exs.length ? `<div class="card">${exs.map(x => {
      const ser = Logic.e1rmSeries(x.id); const vals = ser.map(p => p.value);
      const first = vals[0] || 0, lastV = vals[vals.length - 1] || 0; const pct = first ? Math.round((lastV - first) / first * 100) : 0;
      return `<div class="lib-item prog-row" data-action="ex-progress" data-id="${x.id}">
        <div class="grow0"><div class="ex-title fs14">${esc(x.ex.name)}</div><div class="ex-meta">1RM est. ${lastV.toFixed(0)} kg · ${ser.length} séance${ser.length > 1 ? 's' : ''}</div></div>
        <div class="prog-spark">${sparkSVG(vals, 120, 34)}</div>
        <div class="delta ${pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'} noshrink">${pct > 0 ? '+' : ''}${pct}%</div>
      </div>`;
    }).join('')}</div>` : `<div class="empty">Tes courbes de progression apparaîtront ici après quelques séances.</div>`}

    <h2 class="h-sec">Records</h2>
    ${prs.length ? `<div class="card">${prs.slice(0, 8).map(p => `<div class="lib-item"><span class="chip pr">PR</span><div class="grow"><div class="ex-title fs14">${esc(p.name)}</div><div class="ex-meta">${esc(p.pr.label)}</div></div><div class="muted num fs11">${fmtDate(p.date)}</div></div>`).join('')}</div>` : `<div class="empty">Tes records apparaîtront ici dès ta première séance loggée.</div>`}

    <h2 class="h-sec">Historique</h2>
    ${hist.length ? `<div class="card">${hist.map(s => `<div class="lib-item prog-row" data-action="session-detail" data-id="${s.id}"><div class="grow0"><div class="ex-title fs14">${esc(s.name)}</div><div class="ex-meta">${s.entries.length} exos · ${s.entries.reduce((a, e) => a + e.sets.filter(x => x.done && x.type !== 'warm').length, 0)} séries${s.checkin ? ' · check-in fait' : ''}${s.note ? ' · ✎' : ''}</div></div><div class="muted num fs11">${fmtDate(s.date)}</div></div>`).join('')}</div>` : `<div class="empty"><div class="big">Aucune séance encore</div>Lance ta première séance depuis l’accueil.</div>`}`;
  }

  function openSessionDetail(id) {
    const s = S().sessions.find(x => x.id === id); if (!s) return;
    const d = new Date(s.date);
    const rows = s.entries.map(e => {
      const work = e.sets.filter(x => x.done && x.type !== 'warm');
      const best = work.reduce((a, x) => (x.weight || 0) * (x.reps || 0) > (a.weight || 0) * (a.reps || 0) ? x : a, work[0] || {});
      return `<div class="lib-item"><div class="grow"><div class="ex-title fs13">${esc(e.resolvedName || (S().ex(e.exId) || {}).name || e.exId)}</div><div class="ex-meta">${work.length} série${work.length > 1 ? 's' : ''}${best && best.weight != null ? ` · top ${best.weight} kg × ${best.reps}` : ''}</div>${e.note ? `<div class="ex-note-line">✎ ${esc(e.note)}</div>` : ''}</div>${(e.prs || []).length ? '<span class="chip pr">PR</span>' : ''}</div>`;
    }).join('');
    openSheet(`<div class="grab"></div>
      <div class="eyebrow">${d.toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long' })}</div>
      <h2 class="mt2 mb12">${esc(s.name)}</h2>
      ${s.note ? `<div class="banner info mb12"><div><div class="ttl">Note</div><div class="body">${esc(s.note)}</div></div></div>` : ''}
      <div class="card">${rows || '<div class="empty pad12">Séance sans série loggée.</div>'}</div>
      ${s.checkin ? `<div class="ex-meta mt10">Check-in · énergie ${['—', 'basse', 'correcte', 'top'][s.checkin.energy] || '—'} · sommeil ${['—', 'court', 'correct', 'excellent'][s.checkin.sleep] || '—'}</div>` : ''}
      <button class="btn danger block mt16" data-action="session-delete" data-id="${s.id}">Supprimer cette séance</button>
      <p class="muted" style="font-size:13px;text-align:center;margin-top:8px">La rotation n’est pas affectée — seule l’analyse (volume, records) est recalculée.</p>`);
  }

  function openExProgress(id) {
    const ex = S().ex(id); if (!ex) return;
    const ser = Logic.e1rmSeries(id);
    const vals = ser.map(p => p.value), vols = ser.map(p => p.volume);
    const first = vals[0] || 0, lastV = vals[vals.length - 1] || 0, pct = first ? Math.round((lastV - first) / first * 100) : 0;
    openSheet(`<div class="grab"></div>
      <h2 style="font-size:18px">${esc(ex.name)}</h2>
      <div class="ex-meta mt2 mb14">${esc(ex.musclePrimary)} · ${esc(ex.equipment)}</div>
      <div class="card pad"><div class="between"><div class="eyebrow">1RM estimé</div><span class="delta ${pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'}">${pct > 0 ? '+' : ''}${pct}% · ${lastV.toFixed(1)} kg</span></div>
        <div class="mt10">${sparkSVG(vals, 260, 78,undefined,ser.map(x=>x.date))}</div>
        ${ser.length ? `<button class="btn sm ghost mt10" data-action="one-rm-ex" data-id="${esc(id)}">Calculer mes %</button>` : ''}</div>
      <div class="card pad mt12"><div class="eyebrow">Volume par séance</div><div class="mt10">${sparkSVG(vols, 260, 60, 'var(--steel)')}</div></div>
      <h3 style="font-size:16px;margin:16px 2px 8px">Séance par séance</h3>
      <div class="card">${ser.slice().reverse().map(p => `<div class="lib-item"><div class="grow"><div class="ex-title num fs13">${p.top.weight} kg × ${p.top.reps}</div><div class="ex-meta">1RM est. ${p.value.toFixed(1)} kg · volume ${p.volume}</div></div><div class="muted num fs11">${fmtDate(p.date)}</div></div>`).join('')}</div>`);
  }

  // Liste filtrable d'exercices pour l'éditeur de programme.
  function pickList(q) {
    const t = Store.templateById(progEdit); if (!t) return '';
    q = (q || '').toLowerCase();
    const opts = S().exercises.filter(x => !x.archived && x.musclePrimary !== 'Cardio' && !t.blocks.some(b => b.exId === x.id))
      .filter(x => !q || x.name.toLowerCase().includes(q) || x.musclePrimary.toLowerCase().includes(q) || x.equipment.toLowerCase().includes(q))
      .sort((a, b) => a.musclePrimary.localeCompare(b.musclePrimary) || a.name.localeCompare(b.name));
    if (!opts.length) return '<div class="empty pad">Aucun exercice ne correspond.</div>';
    return `<div class="card">${opts.map(x => `<div class="lib-item prog-row" data-action="tpl-add-do" data-id="${x.id}">
      ${ILLU.forEx(x)}
      <div class="grow0"><div class="ex-title fs14">${esc(x.name)}</div><div class="ex-meta">${esc(x.musclePrimary)} · ${esc(x.equipment)}</div></div>
      <span class="badge-eq">+</span></div>`).join('')}</div>`;
  }

  function openProgramDetail(id) {
    const pr = Store.allPrograms().find(p => p.id === id); if (!pr) return;
    const sessions = S().programs[id] || [];
    // Couverture musculaire hebdomadaire (prouve que tous les muscles sont sollicités).
    const cov = {}; DATA.MUSCLE_GROUPS.forEach(m => cov[m] = 0);
    for (const t of sessions) for (const b of t.blocks) { const ex = S().ex(b.exId); if (ex && cov[ex.musclePrimary] != null) cov[ex.musclePrimary] += b.sets; }
    const covChips = DATA.MUSCLE_GROUPS.map(m => `<span class="chip ${cov[m] >= 8 ? 'ok' : cov[m] >= 4 ? '' : 'ghost'}" style="font-size:13px">${esc(m)} ${cov[m]}</span>`).join(' ');
    const active = S().settings.programId === id;
    openSheet(`<div class="grab"></div>
      <div class="eyebrow">${esc(pr.mode)}</div>
      <h2 style="font-size:22px;margin:2px 0 6px">${esc(pr.name)} · ${esc(pr.days)}</h2>
      ${progWhy(pr)}
      <div class="card pad mb12"><div class="eyebrow mb8">Volume hebdo par muscle (séries)</div><div class="wrap">${covChips}</div><p class="muted" style="font-size:13px;margin:10px 0 0">Tous les groupes sont couverts sur la semaine, y compris mollets et abdos.</p></div>
      <div class="eyebrow mt4 mb8">Les séances &amp; leur logique</div>
      ${sessions.map(t => `<div class="card pad mb8"><div class="between"><b class="fs14">${esc(t.name)}</b><span class="num muted fs11">~${Logic.estimateMinutes(t.blocks)} min</span></div><div class="ex-meta mt2">${esc(t.focus)}</div>${tplLogic(t) ? `<div class="ex-meta mt6">${esc(tplLogic(t))}</div>` : ''}<button class="linkish fs12 mt6" data-action="preview-session" data-id="${esc(t.id)}">Ordre expliqué</button></div>`).join('')}
      <button class="btn ghost block mt8" data-action="principles">Comprendre les principes</button>
      ${active ? '<div class="chip ok mt8">Programme actif</div>' : `<button class="btn primary block mt12" data-action="set-program" data-id="${id}">Choisir ce programme</button>`}`);
  }

  // 1RM (Epley) + table de chargement en %
  function ormTable(w, reps, eq) {
    const oneRM = Logic.e1rm(num(w), num(reps));
    if (!oneRM) return '<div class="empty pad12">Entre un poids et des reps pour estimer ton max.</div>';
    const rows = [[100, 1], [95, 2], [90, 4], [85, 6], [80, 8], [75, 10], [70, 12], [67, 15]];
    return `<div class="orm-1rm">1RM estimé · <b class="num">${oneRM.toFixed(1)} kg</b></div>
      <div class="orm-table">${rows.map(([pct, r]) => {
        const load = Logic.roundToIncrement(oneRM * pct / 100, eq);
        return `<div class="orm-row"><span class="num" style="color:var(--accent-steel)">${pct}%</span><span class="num fw7">${load} kg</span><span class="muted num">~${r} rep${r > 1 ? 's' : ''}</span></div>`;
      }).join('')}</div>`;
  }
  function openOneRM(prefW, prefR, eq) {
    eq = eq || 'barre';
    openSheet(`<div class="grab"></div><h2>Calculateur 1RM &amp; %</h2>
      <p class="muted lead">Estime ton max (formule d’Epley) et la charge à chaque %, arrondie à tes incréments.</p>
      <div class="row">
        <label class="field grow"><span>Poids (kg)</span><input class="num" inputmode="decimal" id="orm-w" value="${prefW ?? ''}" data-action="orm"></label>
        <label class="field grow"><span>Reps</span><input class="num" inputmode="numeric" id="orm-r" value="${prefR ?? ''}" data-action="orm"></label>
      </div>
      <label class="field mt10"><span>Arrondir comme</span><select id="orm-eq" data-action="orm">${['barre', 'haltère', 'machine', 'câble'].map(x => `<option ${x === eq ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <div id="orm-out" class="mt16">${ormTable(prefW, prefR, eq)}</div>`);
  }

  // Plate calculator (barre)
  function plateHTML(weight) {
    const pc = Logic.plateCalc(num(weight) || 0, 'barre');
    if (!pc) return '';
    if (pc.tooLight) return `<div class="empty">La cible est sous le poids de la barre (${pc.bar} kg).</div>`;
    const discs = pc.perSide.flatMap(x => Array.from({ length: x.count }, () => x.plate));
    const bars = discs.map(p => `<div class="disc" style="height:${Math.round(26 + (p / 25) * 34)}px"><span>${p}</span></div>`).join('');
    const list = pc.perSide.map(x => `${x.count}×${x.plate}`).join(' · ') || 'barre seule';
    return `<div class="plate-visual"><div class="plate-sleeve"></div>${bars}<div class="plate-collar"></div></div>
      <div class="platelist num mt10">${pc.ok ? '' : '≈ '}${pc.loaded} kg = barre ${pc.bar} + <b>${list}</b> / côté</div>
      ${pc.ok ? '' : '<div class="muted" style="font-size:13px;text-align:center;margin-top:6px">Charge exacte non atteignable avec tes disques — voici le plus proche en dessous.</div>'}`;
  }
  function openPlateSheet(weight, ex) {
    openSheet(`<div class="grab"></div><h2>Plate calculator</h2>
      <p class="muted lead">${esc(ex.name)} · barre ${S().settings.barWeight} kg. Disques à charger par côté.</p>
      <label class="field"><span>Charge cible (kg)</span><input class="num" inputmode="decimal" id="plate-target" value="${weight || ''}" data-action="plate-target"></label>
      <div id="plate-out" class="mt16">${plateHTML(weight)}</div>`);
  }

  const fmtDate = (iso) => { const d = new Date(iso); return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }); };

  // =====================================================================
  //  RÉGLAGES / PLUS
  // =====================================================================
  const GOAL_LABEL = { masse: 'Prise de masse', recomp: 'Recomposition', seche: 'Sèche' };
  function profileSummary() {
    const p = S().settings.profile || {}; const bits = [];
    bits.push(GOAL_LABEL[p.goal] || 'Objectif non défini');
    if (p.heightCm) bits.push(p.heightCm + ' cm');
    if (p.targetWeightKg) bits.push('cible ' + fmt1(p.targetWeightKg) + ' kg');
    if (p.birthYear) bits.push((new Date().getFullYear() - p.birthYear) + ' ans');
    return esc(bits.join(' · '));
  }
  const themePref = () => { try { const t = localStorage.getItem('chrono-theme'); return t === 'light' || t === 'dark' ? t : 'auto'; } catch (e) { return 'auto'; } };
  // ---- bip de fin de repos (WebAudio : aucun fichier, hors-ligne) ----
  const soundOn = () => { try { return localStorage.getItem('chrono-sound') !== 'off'; } catch (e) { return true; } };
  let audioCtx = null;
  // À appeler dans un geste utilisateur (tap sur ✓) : iOS n'autorise le son qu'à cette condition.
  function armSound() {
    if (!soundOn()) return;
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; if (!audioCtx) audioCtx = new AC(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) {}
  }
  function beep() {
    if (!soundOn() || !audioCtx || audioCtx.state !== 'running') return;
    try {
      [0, 0.22].forEach((at, k) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + at;
        o.type = 'sine'; o.frequency.value = k ? 1175 : 880;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.18);
      });
    } catch (e) {}
  }
  function viewMore() {
    const s = S().settings;
    return `


    <div class="card pad stack mb14 appearance">
      <div class="eyebrow">Apparence</div>
      <div class="seg2 theme-seg" data-seg="theme" data-i="${['auto', 'light', 'dark'].indexOf(themePref())}">
        ${[['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']].map(([v, l]) => `<button class="seg-btn ${themePref() === v ? 'on' : ''}" data-action="theme" aria-pressed="${themePref()===v}" data-v="${v}">${glyph(({auto:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 3v18',light:'M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10M12 2v1m0 18v1M2 12h1m18 0h1M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',dark:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11'})[v])}${l}</button>`).join('')}
      </div>
      <p class="muted fine">Auto suit le réglage de ton téléphone.</p>
    </div>

    <div class="card pad mb14 profile-row">
      <div class="between"><span class="profile-icon" aria-hidden="true">${glyph('M12 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 21a8 7 0 0 1 16 0')}</span><div class="grow0"><div class="eyebrow">Mon profil</div>
        <div class="ex-meta mt4">${profileSummary()}</div></div>
        <button class="btn sm steel" data-action="profile-open">Modifier</button></div>
    </div>

    <div class="card pad stack">
      <div class="eyebrow">Pendant la séance</div>
      <label class="row gap8"><input type="checkbox" data-action="sound" ${soundOn() ? 'checked' : ''}><span class="fs14">Bip à la fin du repos</span></label>
      <p class="muted fine">Deux bips courts quand le chrono arrive à zéro. Suit le bouton silencieux du téléphone. L’écran reste allumé pendant toute la séance.</p>
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Incréments disponibles en salle</div>
      <p class="muted fine">Les suggestions de charge s’arrondiront à ces pas.</p>
      ${Object.entries(s.increments).map(([k, v]) => `<label class="field"><span>${esc(k)} — pas (kg)</span><input class="num" inputmode="decimal" value="${v}" data-action="increment" data-k="${esc(k)}"></label>`).join('')}
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Barre & disques</div>
      <p class="muted fine">Sert au calcul des disques pendant la séance.</p>
      <label class="field"><span>Poids de la barre (kg)</span><input class="num" inputmode="decimal" value="${s.barWeight}" data-action="barweight"></label>
      <label class="field"><span>Disques disponibles (kg, séparés par des virgules)</span><input class="num" value="${(s.plates || []).join(', ')}" data-action="plates-setting"></label>
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Temps de repos (secondes)</div>
      <div class="row">
        <label class="field grow"><span>Compounds</span><input class="num" inputmode="numeric" value="${s.restByRole.compound}" data-action="rest" data-k="compound"></label>
        <label class="field grow"><span>Isolations</span><input class="num" inputmode="numeric" value="${s.restByRole.isolation}" data-action="rest" data-k="isolation"></label>
      </div>
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Plans & rappels</div>
      <p class="muted fine">« Si [jour · heure], alors ta séance. » Le rappel s’accroche à ce moment — notification locale, aucun serveur.</p>
      ${(s.plans && s.plans.length) ? `<div style="display:flex;flex-direction:column;gap:8px">${s.plans.slice().sort((a, b) => a.day - b.day || a.time.localeCompare(b.time)).map(p => `<div class="plan-item"><div class="fs13"><b>${DAY_NAMES[p.day]}</b> · <span class="num">${p.time}</span>${p.anchor ? ` · <span class="muted">${esc(p.anchor)}</span>` : ''}</div><button class="btn ghost sm danger" data-action="plan-remove" data-id="${esc(p.id)}">✕</button></div>`).join('')}</div>` : '<div class="muted fs12">Aucun plan pour l’instant.</div>'}
      <button class="btn block" data-action="add-plan">+ Ajouter un plan</button>
      <button class="btn block" data-action="enable-reminder">${(typeof Notification !== 'undefined' && Notification.permission === 'granted') ? 'Rappels activés ✓' : 'Activer les rappels'}</button>
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Deload</div>
      <button class="btn block" data-action="apply-deload">Appliquer une semaine de deload (−40%)</button>
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Données</div>
      <p class="muted fs13">L’export contient aussi ta séance en cours. Garde une copie hors de cet appareil avant une restauration.</p>
      <button class="btn block" data-action="export">Exporter mes données (JSON)</button>
      <button class="btn block" data-action="import">Importer une sauvegarde</button>
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Crédits</div>
      <p class="fs13 mt0"><a href="https://repdb.co/" target="_blank" rel="noopener">Exercise data by RepDB (repdb.co)</a> · ${moves.length} mouvements.</p>
      <p class="fs13 mt0">Illustrations complémentaires : <b>Everkinetic</b> (Greg Priday et contributeurs), licence
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" target="_blank" rel="noopener">CC BY-SA 4.0</a>,
        adaptées (trait seul, couleurs du thème). Source : <a href="https://github.com/everkinetic/data" target="_blank" rel="noopener">github.com/everkinetic/data</a>.</p>
      <p class="muted fine">${Object.keys(ILLU.lib.EK).length} illustrations Everkinetic conservées pour les variantes et les choix enregistrés.</p>
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Labo · expérimental</div>
      <p class="muted fine">Coach Silencieux : compte tes reps par la caméra, 100 % sur l’appareil, rien n’est enregistré. Bêta.</p>
      <a class="btn block" href="./proto/coach-silencieux.html" style="text-decoration:none;display:flex;align-items:center;justify-content:center">Ouvrir le Coach Silencieux ▸</a>
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Santé &amp; énergie</div>
      <p class="muted fine">Importe énergie active, pas et poids depuis Apple Santé via un Raccourci iOS. Tout reste sur ton téléphone.</p>
      <button class="btn block" data-action="energy-health">Importer depuis Santé</button>
      <button class="btn block" data-action="energy-settings">Activité &amp; calcul des calories</button>
    </div>

    <div class="card pad stack mt14">
      <div class="eyebrow">Version & mises à jour</div>
      <div class="between"><span class="num fw7">Version ${window.APP_VERSION || '—'}</span>
        <button class="btn ghost sm" data-action="check-updates">Vérifier les mises à jour</button></div>
      <p class="muted fine">L’app se met à jour toute seule à la réouverture. Ce bouton force la vérification. Tes données restent intactes.</p>
    </div>

    <button class="btn danger block mt18" data-action="reset">Réinitialiser l’application</button>
    <p class="muted" style="font-size:13px;text-align:center;margin-top:18px">Chronographe · 100% local · aucune donnée ne quitte ton téléphone.</p>`;
  }

  // =====================================================================
  //  ÉDITEUR DE PROGRAMME (réordonner / ajouter / retirer / séries)
  // =====================================================================
  let progEdit = null;      // templateId en cours d'édition
  let pendingProgram = null; // programme visé par l'éditeur (perso fraîchement créé)
  let lastPickQuery = null;  // dernière requête du sélecteur d'exercices
  function viewProgram() {
    const pid = pendingProgram || S().settings.programId;
    const order = S().programs[pid] || [];
    const meta = Store.allPrograms().find(p => p.id === pid) || Store.activeProgram();
    if (!progEdit) {
      return `<div class="between mb12"><h2>${esc(meta.name)}</h2><button class="btn ghost sm" data-nav="train">Retour</button></div>
      ${pid !== S().settings.programId ? '<span class="chip ghost fs10">Non actif</span>' : ''}
      ${order.length ? `<div class="card">${order.map(t => `<div class="lib-item">
        <div class="grow0"><div class="ex-title fs15">${esc(t.name)}</div><div class="ex-meta">${t.blocks.length} exercices · ~${Logic.estimateMinutes(t.blocks)} min${t.focus ? ' · ' + esc(t.focus) : ''}</div></div>
        <button class="btn ghost sm" data-action="tpl-dup" data-id="${t.id}" aria-label="Dupliquer ${esc(t.name)}">${glyph('M9 9h12v12H9zM5 15H3V3h12v2')}</button>
        <button class="btn ghost sm danger" data-action="tpl-del" data-id="${t.id}" aria-label="Supprimer ${esc(t.name)}">${glyph('M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7')}</button>
        <button class="btn ghost sm" data-action="edit-template" data-id="${t.id}">Éditer</button></div>`).join('')}</div>`
        : '<div class="empty"><div class="big">Aucune séance</div>Crée ta première séance ci-dessous.</div>'}
      <button class="btn primary block mt14" data-action="tpl-new">+ Créer une séance</button>`;
    }
    const t = Store.templateById(progEdit);
    return `<div class="between mb6"><h2>${esc(t.name)}</h2><button class="btn ghost sm" data-action="prog-back">Séances</button></div>
    <div class="row mb12 gap8"><span class="ex-meta grow">${esc(t.focus || 'Sans focus')} · ~${Logic.estimateMinutes(t.blocks)} min</span>
      <button class="btn ghost sm" data-action="tpl-rename" data-id="${t.id}">Renommer</button></div>
    <div class="card">
      ${t.blocks.map((b, i) => { const ex = S().ex(b.exId); return `<div class="lib-item editor-row">
        <div class="sort-controls">
          <button class="btn ghost sm" data-action="tpl-up" aria-label="Monter l’exercice" data-i="${i}" ${i === 0 ? 'disabled' : ''}>▲</button>
          <button class="btn ghost sm" data-action="tpl-down" aria-label="Descendre l’exercice" data-i="${i}" ${i === t.blocks.length - 1 ? 'disabled' : ''}>▼</button>
        </div>
        <div class="grow0"><div class="ex-title fs14">${esc(ex ? ex.name : b.exId)}</div><div class="ex-meta">${ex ? esc(ex.musclePrimary) : ''}</div></div>
        <div class="row" style="gap:4px"><button class="btn ghost sm" data-action="tpl-sets-minus" aria-label="Retirer une série" data-i="${i}">−</button><span class="num" style="min-width:48px;text-align:center">${b.sets} séries</span><button class="btn ghost sm" data-action="tpl-sets-plus" aria-label="Ajouter une série" data-i="${i}">+</button></div>
        <button class="btn ghost sm danger" data-action="tpl-remove" aria-label="Retirer ${esc(ex?.name || b.exId)}" data-i="${i}">✕</button>
      </div>`; }).join('')}
    </div>
    <button class="btn primary block mt14" data-action="tpl-add">+ Ajouter un exercice</button>`;
  }

  // =====================================================================
  //  SHEETS (modales bas d'écran)
  // =====================================================================
  // Verrouille le défilement de la page derrière une couche modale.
  // Sur iOS, `overflow:hidden` ne suffit pas → on fige le body en position fixe.
  let lockedScrollY = 0, scrollLocked = false;
  function syncOverlayState() {
    const open = !!(document.getElementById('sheet') || document.getElementById('onboard'));
    const appEl = app();
    if (appEl) appEl.inert = open;
    document.getElementById('tabbar').inert = open;
    if (appEl) appEl.setAttribute('aria-hidden', open ? 'true' : 'false');
    const tb = document.getElementById('tabbar'); if (tb) tb.setAttribute('aria-hidden', open ? 'true' : 'false');
    if (open && !scrollLocked) {
      lockedScrollY = window.scrollY;
      document.body.style.position = 'fixed';
      document.body.style.top = `-${lockedScrollY}px`;
      document.body.style.left = '0'; document.body.style.right = '0';
      scrollLocked = true;
    } else if (!open && scrollLocked) {
      document.body.style.position = ''; document.body.style.top = '';
      document.body.style.left = ''; document.body.style.right = '';
      window.scrollTo(0, lockedScrollY);
      scrollLocked = false;
    }
  }

  let sheetTrigger;
  function openSheet(html) {
    const swap = !!document.getElementById('sheet'); // une feuille en remplace une autre : fondu, pas de re-montée
    if (!swap) sheetTrigger = document.activeElement;
    closeSheet(true);
    const bd = document.createElement('div');
    bd.className = 'sheet-backdrop' + (swap ? ' swap' : ''); bd.id = 'sheet';
    bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1">
      <div class="sheet-head"><span class="grab-h"></span>
        <button class="sheet-close" data-action="close-sheet" aria-label="Fermer">${glyph('M6 6l12 12M6 18L18 6')}</button></div>
      ${html}</div>`;
    bd.addEventListener('click', e => { if (e.target === bd) closeSheet(); });
    document.body.appendChild(bd);
    attachSwipeToClose(bd.querySelector('.sheet-head'), bd.querySelector('.sheet'));
    const title = bd.querySelector('h2, h1, .big') || bd.querySelector('.eyebrow');
    bd.firstElementChild.setAttribute('aria-label', title?.textContent.trim() || 'Options');
    bd.firstElementChild.focus({ preventScroll: true }); // entre dans le dialogue sans ouvrir le clavier
    syncOverlayState();
  }
  function closeSheet(silent) {
    const s = document.getElementById('sheet');
    if (s) {
      s.inert = true;
      if (silent || reducedMotion()) s.remove();
      else { s.removeAttribute('id'); s.classList.add('closing'); setTimeout(() => s.remove(), 220); } // sortie animée, l'id libéré tout de suite
    }
    pendingRestore = null;
    if (!silent) {
      syncOverlayState();
      if (s && sheetTrigger?.isConnected) sheetTrigger.focus({ preventScroll: true });
    }
  }

  // Glisser la poignée vers le bas pour fermer (geste attendu sur mobile).
  function attachSwipeToClose(handle, sheet) {
    if (!handle || !sheet) return;
    let startY = null;
    handle.addEventListener('touchstart', (e) => { startY = e.touches[0].clientY; sheet.classList.add('dragging'); sheet.style.animation = 'none'; }, { passive: true });
    handle.addEventListener('touchmove', (e) => {
      if (startY == null) return;
      const dy = e.touches[0].clientY - startY;
      if (dy > 0) sheet.style.transform = `translateY(${dy}px)`;
    }, { passive: true });
    handle.addEventListener('touchend', (e) => {
      if (startY == null) return;
      const dy = (e.changedTouches[0].clientY - startY);
      sheet.classList.remove('dragging');
      if (dy > 70) { // part de là où le doigt l'a lâchée
        const bd = sheet.parentElement; bd.removeAttribute('id'); bd.style.pointerEvents = 'none';
        sheet.style.transition = 'transform 200ms cubic-bezier(.5,0,.9,.4)'; sheet.style.transform = 'translateY(100%)';
        bd.style.transition = 'opacity 200ms ease'; bd.style.opacity = '0';
        bd.inert = true;
        pendingRestore = null;
        setTimeout(() => bd.remove(), 210); syncOverlayState();
        if (sheetTrigger?.isConnected) sheetTrigger.focus({ preventScroll: true });
      } else sheet.style.transform = ''; // retour au ressort
      startY = null;
    });
  }

  // Petit message éphémère (remplace les alertes système, trop brutales en PWA).
  function toast(msg, kind) {
    const t = document.createElement('div');
    t.className = 'toast' + (kind ? ' ' + kind : ''); t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 2600);
  }

  // =====================================================================
  //  TIMER CHRONOGRAPHE (élément signature)
  // =====================================================================
  // Wake Lock : garde l'écran allumé pendant le repos (iOS 16.4+, Chrome…). Sans effet si non supporté.
  let wakeLock = null;
  async function requestWake() { try { if ('wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {} }
  function releaseWake() { try { if (wakeLock) { wakeLock.release(); wakeLock = null; } } catch (e) {} }

  // Validation d'une série : le ✓ est tamponné, la ligne se verrouille, le compteur avance.
  // Renvoie le centre du ✓ (origine de l'ouverture du chrono).
  function stampSet(b, si) {
    const btn = document.querySelector(`.set-check[data-b="${b}"][data-s="${si}"]`); if (!btn) {
      const count = document.querySelector('.eq-progress span');
      if(count && !reducedMotion()){
        const tick=document.createElement('b');
        tick.textContent='✓ ';
        tick.setAttribute('aria-hidden','true');
        count.prepend(tick);
        tick.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],{duration:220});
        setTimeout(()=>tick.remove(),900);
      }
      return null;
    }
    const r = btn.getBoundingClientRect();
    const origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (reducedMotion() || !btn.animate) return origin;
    btn.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],{duration:220});
    return origin;
  }

  // Le chrono est piloté par une échéance (endAt) et non par un compteur d'intervalles :
  // il reste juste même si l'app passe en arrière-plan. L'aiguille tourne en rAF (transform seul).
  const R = 140, CIRC = 2 * Math.PI * R;
  // Déplacer le vrai champ afin de garder sa valeur, son pas et sa sauvegarde.
  function syncRestControls() {
    const node=timer.node, slot=node.querySelector('.next-load');
    const consoleEl=app().querySelector('.solo .eq-console');
    const compact=node.classList.contains('compact');
    const weight=node.querySelector('.weight');
    if(weight && consoleEl) {
      if(consoleEl.querySelector('.weight')) weight.remove();
      else consoleEl.querySelector('.eq-pair').before(weight);
    }
    if(!compact && consoleEl) slot.append(consoleEl.querySelector('.weight'));
    slot.hidden=compact || !consoleEl;
  }
  function compactTimer(small) {
    if(!timer) return;
    timer.node.classList.toggle('compact',small);
    timer.node.querySelector('[data-action="rest-size"]').textContent=small?'Repos':'Revenir à la série';
    syncRestControls();
    if (route==='session') window.scrollTo(0,0);
  }
  function startTimer(seconds, exId, origin, prLabel, record) {
    stopTimer(true);
    requestWake();
    const ex = S().ex(exId);
    const cue = ex && ex.elbowSensitive
      ? `<div class="timer-cue"><b>Coude sensible</b> — contrôle la trajectoire, garde le coude fixe, pas de verrouillage forcé en extension.</div>`
      : `<div class="timer-cue">Respire, prépare la prochaine série.</div>`;
    const ov = document.createElement('div');
    ov.className = 'eq-rest'; ov.id = 'timer';
    ov.setAttribute('role', 'region'); ov.setAttribute('aria-label', 'Minuteur de repos');
    if (origin) { ov.style.setProperty('--ox', origin.x + 'px'); ov.style.setProperty('--oy', origin.y + 'px'); }
    const count=app().querySelector('.eq-progress span')?.lastChild?.textContent||'';
    const nextBlock=S().draft.blocks[activeIndex(S().draft)];
    const nextEx=nextBlock && S().ex(nextBlock.exId);
    const art=app().querySelector('.solo .illu-btn img');
    ov.innerHTML = `
      <div class="eq-rest-name"><h1>Repos</h1>
        <div class="between"><div><h2>${esc(ex?.name || '')}</h2><small>${esc(count)}</small></div>
        ${art && nextEx?.id===exId?`<img src="${esc(art.src)}" alt="">`:''}</div></div>
      <div class="dial" id="dial">
        <svg viewBox="0 0 320 320" aria-hidden="true">${dialTicks(160, 158, 146, 151)}
          <circle class="track" cx="160" cy="160" r="${R}"/>
          <circle class="prog" id="prog" cx="160" cy="160" r="${R}" stroke-dasharray="${CIRC}" stroke-dashoffset="0"/>
          <g class="needle" id="needle"><line x1="160" y1="34" x2="160" y2="6"/><circle cx="160" cy="20" r="5"/></g></svg>
        <div class="readout"><div class="t num" id="t-read">0:00</div><div class="lbl">repos restant</div></div>
      </div>
      ${cue}
      <div class="timer-controls">
        <button class="btn" data-action="timer-add">+30 s</button>
        <button class="btn" data-action="timer-skip">Passer</button>
      </div>
      ${prLabel ? `<div class="timer-pr" role="status">${record?.kind==='weight'?`<div><span class="pr-star" aria-hidden="true">✦</span> Record de charge<br><small>Ancien record ${fmt1(record.previous)} kg</small></div><strong>${fmt1(record.value)} kg</strong>`:'✦ '+esc(prLabel)}</div>` : ''}
      <div class="next-load" hidden><b>Charge${nextEx && nextEx.id!==exId?`<br><small>${esc(nextEx.name)}</small>`:''}</b></div>
      <button class="btn" data-action="rest-size">Revenir à la série</button>
      ${ex ? `<button class="btn timer-save" data-action="timer-save-rest">Mémoriser ce repos pour ${esc(ex.name)}</button>` : ''}`;
    app().querySelector('.eq-progress').after(ov);
    timer = {node:ov,total:seconds,remaining:seconds,endAt:Date.now()+seconds*1000,exId,shown:-1};
    timer.interval=setInterval(paintTimer,250);
    paintTimer();
    syncRestControls();
    window.scrollTo(0,0);
    if(!reducedMotion()){
      const motion={duration:780,easing:'cubic-bezier(.2,.8,.2,1)'};
      ov.querySelector('.pr-star')?.animate([{scale:1},{scale:1.1,offset:.4},{scale:1}],motion);
      const award=ov.querySelector('.timer-pr');
      if(award) {
        const shine=document.createElement('i');
        shine.className='pr-shine';
        award.append(shine);
        shine.animate([{transform:'translateX(-110%)'},{transform:'translateX(110%)'}],motion).onfinish=()=>shine.remove();
      }
    }
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)paintTimer();});
  function paintTimer() {
    if(!timer)return;
    const left=Math.ceil((timer.endAt-Date.now())/1000);
    if(left<=0){endTimer();return;}
    if(left===timer.shown)return;
    timer.remaining=left;
    const frac = Math.max(0, Math.min(1, left / timer.total));
    const prog = document.getElementById('prog'); const needle = document.getElementById('needle');
    if (prog) prog.setAttribute('stroke-dashoffset', String(-CIRC * (1 - frac)));
    if (needle) needle.style.transform = `rotate(${((1 - frac) * 360).toFixed(2)}deg)`;
    if (timer.shown !== timer.remaining) { // le texte ne change qu'une fois par seconde
      timer.shown = timer.remaining;
      const m = Math.floor(timer.remaining / 60), s = timer.remaining % 60;
      const read = document.getElementById('t-read'); if (read) read.textContent = `${m}:${String(s).padStart(2, '0')}`;
      const dial = document.getElementById('dial'); if (dial) dial.classList.toggle('ending', timer.remaining <= 10);
    }
  }
  function endTimer() {
    beep();
    if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    try { if (Notification && Notification.permission === 'granted') new Notification('Repos terminé', { body: 'Prochaine série.', tag: 'rest', silent: false }); } catch (e) {}
    stopTimer(false, 'done');
  }
  // how : 'done' (fin naturelle → flash puis retour) | 'out' (passé → fondu) ; instant = retrait sec.
  function stopTimer(instant, how) {
    if (!timer) return;
    clearInterval(timer.interval);
    const expanded=!timer.node.classList.contains('compact');
    timer.node.classList.add('compact');
    syncRestControls();
    timer.node.remove();
    if(expanded && route==='session') window.scrollTo(0,0);
    timer=null;
    if(route!=='session')releaseWake();
  }

  // =====================================================================
  //  DRAFT (démarrer / manipuler une séance)
  // =====================================================================
  function sessionPlan(template, budget) {
    const active = Logic.activeBlocks(template);
    const plan = budget < 60 ? Logic.recompose(active, budget) : { blocks: active, dropped: [] };
    const original = DATA.PROGRAMS.find(p => p.id === 'fbs3').sessions.find(t => t.id === template.id);
    // Garder uniquement les paires d’origine complètes et adjacentes après une coupe.
    if (original) {
      for (let i = 0; i < original.blocks.length - 1; i += 2) {
        const a = plan.blocks.findIndex(b => b.exId === original.blocks[i][0]);
        if (a >= 0 && plan.blocks[a + 1]?.exId === original.blocks[i + 1][0]) {
          plan.blocks[a].pair = plan.blocks[a + 1].pair = i + 1;
        }
      }
    }
    plan.minutes = Logic.estimateMinutes(plan.blocks);
    return plan;
  }

  function buildDraft(template, budget) {
    const { blocks, dropped, minutes } = sessionPlan(template, budget);
    const draftBlocks = blocks.map(b => {
      const ex = S().ex(b.exId);
      const prog = Logic.progression(b.exId);
      const last = Logic.lastOccurrence(b.exId);
      const guessW = prog && prog.type === 'load' ? prog.to : (prog && prog.weight) || (last ? Math.max(...last.entry.sets.map(s => s.weight || 0)) : null);
      const sets = Array.from({ length: b.sets }, () => ({ weight: guessW ?? '', reps: '', rir: '', done: false, type: 'normal' }));
      return { exId: b.exId, sets, substitutedFrom: null, pair: b.pair, note: '' };
    });
    return {
      templateId: template.id, name: template.name, code: template.code, focus: template.focus, note: template.note || '',
      startedAt: new Date().toISOString(), timeBudget: budget || 60, estimatedMinutes: minutes, dropped,
      blocks: draftBlocks,
      cardio: { ...S().settings.cardioDefault, enabled: true, done: false },
      checkin: null,
    };
  }

  async function finishSession() {
    const d = S().draft;
    const entries = d.blocks
      .map(b => {
        const ex = S().ex(b.exId);
        const sets = b.sets.map(s => ({ weight: num(s.weight), reps: num(s.reps), rir: num(s.rir), done: !!s.done, type: s.type || 'normal' }));
        if (!sets.some(s => s.done)) return null;
        const prs = Logic.prForEntry(b.exId, sets, d.startedAt);
        return { exId: b.exId, resolvedName: ex ? ex.name : b.exId, musclePrimary: ex ? ex.musclePrimary : '', role: ex ? ex.role : 'isolation', substitutedFrom: b.substitutedFrom, sets, prs, note: b.note || '' };
      })
      .filter(Boolean);

    // 1) Récap de fin → 2) check-in → 3) persistance
    const recap = computeRecap(d, entries);
    sessionNote = '';
    openRecap(recap, async () => {
      const session = {
        id: Date.now(), date: new Date().toISOString(), templateId: d.templateId, name: d.name, code: d.code,
        entries, cardio: d.cardio.done ? d.cardio : null, checkin: null, timeBudget: d.timeBudget, note: sessionNote || '', durationMin: recap.duration,
      };
      try {
        await Store.finishSession(session);
      } catch {
        toast('Enregistrement impossible. Ta séance reste ouverte. Vérifie le stockage et réessaie.');
        return;
      }
      closeSheet(); recapContinue=null; stopTimer(true); go('home');
      // Le ressenti est un complément : fermer cette feuille ne perd plus la séance.
      openCheckin(async (checkin) => {
        if (checkin) { session.checkin = checkin; await Store.saveSession(session); }
        closeSheet(); render();
      });
    });
  }

  function computeRecap(d, entries) {
    let volume = 0, workingSets = 0;
    const muscles = {};
    for (const e of entries) for (const s of e.sets) {
      if (!s.done || s.type === 'warm') continue;
      volume += (s.weight || 0) * (s.reps || 0);
      workingSets++;
      muscles[e.musclePrimary] = (muscles[e.musclePrimary] || 0) + 1;
    }
    const prs = entries.flatMap(e => (e.prs || []).map(p => ({ name: e.resolvedName, label: p.label })));
    const duration = Math.max(1, Math.round((Date.now() - new Date(d.startedAt).getTime()) / 60000));
    return { name: d.name, volume: Math.round(volume), volumeT: (volume / 1000), workingSets, muscles, prs, duration, cardio: d.cardio.done ? d.cardio : null };
  }

  function openRecap(r, onContinue) {
    const muscleChips = Object.entries(r.muscles).sort((a, b) => b[1] - a[1])
      .map(([m, n]) => `<span class="chip ok fs11">${esc(m)} ${n}</span>`).join(' ');
    openSheet(`<div class="grab"></div>
      <div class="view">
      <div class="eyebrow success-mark">${glyph('M5 12l5 5L20 6')} Séance terminée</div>
      <h2 class="mt4 mb14">${esc(r.name)}, bouclé.</h2>
      ${!r.workingSets ? '<p class="banner warn">Échauffement seul. Enregistrer fera avancer le programme et comptera dans ta régularité.</p>' : ''}
      <div class="recap-kpis">
        <div class="recap-kpi"><div class="v num"><span data-count="${r.volumeT >= 1 ? r.volumeT.toFixed(1) : r.volume}" data-dec="${r.volumeT >= 1 ? 1 : 0}">0</span><span class="u">${r.volumeT >= 1 ? ' t' : ' kg'}</span></div><div class="k">Volume travaillé</div></div>
        <div class="recap-kpi"><div class="v num"><span data-count="${r.duration}">0</span><span class="u"> min</span></div><div class="k">Durée réelle</div></div>
        <div class="recap-kpi"><div class="v num"><span data-count="${r.workingSets}">0</span></div><div class="k">Séries de travail</div></div>
      </div>
      ${r.prs.length ? `<div class="banner volt mt12"><div><div class="ttl">${r.prs.length} record${r.prs.length > 1 ? 's' : ''} battu${r.prs.length > 1 ? 's' : ''}</div>${r.prs.map(p => `<div class="body">${esc(p.name)} · ${esc(p.label)}</div>`).join('')}</div></div>` : ''}
      ${muscleChips ? `<div class="card pad mt12"><div class="eyebrow mb8">Muscles touchés</div><div class="wrap">${muscleChips}</div></div>` : ''}
      ${r.cardio ? `<div class="ex-meta mt10">Finisher · marche ${r.cardio.duration} min · ${r.cardio.incline}% · ${r.cardio.speed} km/h</div>` : ''}
      <label class="field mt14"><span>Note de séance (optionnel)</span><textarea id="recap-note" rows="2" placeholder="Sensations, douleurs, énergie…"></textarea></label>
      <button class="btn primary block mt14" data-action="recap-continue">${r.workingSets ? 'Enregistrer la séance' : 'Confirmer et avancer'}</button>
      </div>`);
    recapContinue = onContinue;
    countUp(document.getElementById('sheet'));
  }
  // Les KPIs comptent jusqu'à leur valeur (une fois, à l'ouverture du récap).
  function countUp(root) {
    if (!root) return;
    root.querySelectorAll('[data-count]').forEach((el, k) => {
      const to = parseFloat(el.dataset.count) || 0, dec = +el.dataset.dec || 0;
      const fmt = (v) => dec ? v.toFixed(dec) : String(Math.round(v));
      el.textContent=fmt(to).replace('.',',');
      if(!reducedMotion()) el.closest('.recap-kpi')?.animate([{opacity:0,translate:'0 8px'},{opacity:1,translate:'0 0'}],{duration:240,delay:k*40,fill:'backwards'});
    });
  }
  let recapContinue = null;
  let sessionNote = '';

  function openCheckin(cb) {
    const opt = (field, val, label) => `<button class="btn block" aria-pressed="false" data-ck="${field}" data-v="${val}">${label}</button>`;
    let state = { energy: null, sleep: null };
    openSheet(`<div class="grab"></div>
      <div class="success-mark" aria-hidden="true">${glyph('M5 12l5 5L20 6')}</div><h2>Séance enregistrée</h2>
      <p class="muted lead">Comment te sens-tu ? Ton énergie et ton sommeil aident à adapter les prochaines séances.</p>
      <div class="eyebrow">Énergie</div>
      <div class="row mt8 mb14" id="ck-energy">${opt('energy', 1, 'Basse')}${opt('energy', 2, 'Correcte')}${opt('energy', 3, 'Top')}</div>
      <div class="eyebrow">Sommeil</div>
      <div class="row mt8 mb14" id="ck-sleep">${opt('sleep', 1, 'Court')}${opt('sleep', 2, 'Correct')}${opt('sleep', 3, 'Excellent')}</div>
      <button class="btn primary block" id="ck-done" disabled>Enregistrer le ressenti</button>
      <button class="btn ghost block mt8" id="ck-skip">Passer</button>`);
    const sheet = document.getElementById('sheet');
    sheet.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ck]');
      if (b) {
        const f = b.dataset.ck; state[f] = +b.dataset.v;
        sheet.querySelectorAll(`#ck-${f} .btn`).forEach(x => {
          x.classList.remove('primary');
          x.setAttribute('aria-pressed',String(x===b));
        });
        b.classList.add('primary');
        sheet.querySelector('#ck-done').disabled = !(state.energy && state.sleep);
      }
      if (e.target.id === 'ck-done') cb(state);
      if (e.target.id === 'ck-skip') cb(null);
    });
  }

  const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };

  // =====================================================================
  //  EXPORT / IMPORT
  // =====================================================================
  async function doExport() {
    const data = {
      _app: 'chronographe', _version: 2, programsVersion: Store.PROGRAMS_VERSION, draft: S().draft, exportedAt: new Date().toISOString(),
      exercises: S().exercises, sessions: S().sessions, settings: S().settings,
      programs: S().programs, body: S().body || [], goals: S().goals || [], energy: S().energy || { days: {} }, food: S().food,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `chronographe-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  let pendingRestore = null;
  function doImport() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = async () => {
      const file = inp.files[0]; if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        const snapshot = Store.prepareRestore(data);
        openSheet(`<h2>Restaurer la sauvegarde ?</h2>
          <p class="lead">${esc(file.name)} · ${snapshot.sessions.length} séances, ${snapshot.body.length} mesures et ${Object.keys(snapshot.meta.food.days).length} jours de repas.</p>
          <p class="mt12">Le contenu de cet appareil sera remplacé, y compris les réglages et la séance en cours. Ferme les autres onglets de Chronographe avant de continuer.</p>
          <p class="mt12">${snapshot.meta.draft ? 'Séance à reprendre : ' + esc(snapshot.meta.draft.name) : 'Aucune séance en cours dans le fichier.'}</p>
          <div class="stack mt16">
            <button class="btn block" data-action="export">Sauvegarder mes données actuelles</button>
            <button class="btn block danger" data-action="restore-confirm">Remplacer mes données</button>
            <button class="btn block" data-action="close-sheet">Annuler</button>
          </div>`);
        pendingRestore = data;
      } catch {
        toast('Fichier invalide ou incompatible. Aucune donnée modifiée.');
      }
    };
    inp.click();
  }

  // =====================================================================
  //  GESTIONNAIRE D'ÉVÉNEMENTS (délégation)
  // =====================================================================
  async function onClick(e) {
    const nav = e.target.closest('[data-nav]'); if (nav) { if (nav.dataset.nav === 'program') { progEdit = null; pendingProgram = null; } go(nav.dataset.nav); return; }
    const el = e.target.closest('[data-action]'); if (!el) return;
    const a = el.dataset.action;
    if (a.startsWith('food-') && await foodAction(a, el)) return;
    const d = S().draft;

    switch (a) {
      case 'close-sheet': closeSheet(); break;
      case 'theme': { try { localStorage.setItem('chrono-theme', el.dataset.v); } catch (err) {} if (window.applyTheme) window.applyTheme(); render(); break; }

      // ---- démarrage séance : sélecteur de temps ----
      case 'start-picker': {
        const t = Store.todayTemplate();
        openSheet(`<div class="grab"></div><h2>${esc(t.name)}</h2>
          <p class="muted lead">Durées estimées hors cardio. Les formats courts retirent d’abord les exercices d’isolation puis réduisent certaines séries.</p>
          <div class="stack">
            ${[60, 40, 25].map((budget, i) => {
              const { minutes } = sessionPlan(t, budget);
              const label = ['Complète', 'Resserrée', 'Essentielle'][i];
              return `<button class="btn block ${i ? '' : 'primary'}" data-action="start" data-budget="${budget}"><span>${label}</span> <span>≈ ${minutes} min${minutes > budget ? ' (+' + (minutes - budget) + ' min sur ' + budget + ')' : ''}</span></button>`;
            }).join('')}
          </div>`);
        break;
      }
      case 'start': {
        const t = Store.todayTemplate();
        listMode=false; focusBlock=null;
        S().draft = buildDraft(t, +el.dataset.budget);
        if (!S().draft.blocks.length) {
          S().draft = null;
          toast('Aucun exercice disponible. Modifie la séance ou choisis un autre format.');
          break;
        }
        await Store.saveDraft(); closeSheet(); go('session');
        break;
      }
      case 'reorder': {
        const up = Store.upcoming(6);
        openSheet(`<div class="grab"></div><h2>Changer la séance du jour</h2>
          <p class="muted lead">Touche une séance pour la voir en entier, puis mets-la à aujourd’hui. La séance prévue se décale d’un cran.</p>
          <div class="card">${Store.currentOrder().map(t => `<div class="lib-item prog-row" data-action="preview-session" data-id="${esc(t.id)}"><div class="grow0"><div class="ex-title fs15">${esc(t.name)}</div><div class="ex-meta">${esc(t.focus)} · ~${Logic.estimateMinutes(Logic.activeBlocks(t))} min</div></div><span class="badge-eq">Aperçu</span></div>`).join('')}</div>`);
        break;
      }

      case 'abort': openSheet(`<div class="grab"></div><h2>Quitter la séance ?</h2><p class="muted lead">Ta progression n’est pas encore enregistrée. Tu peux reprendre plus tard depuis l’accueil, ou tout effacer.</p><button class="btn block" data-action="close-sheet">Reprendre plus tard</button><button class="btn danger block mt8" data-action="abort-confirm">Abandonner la séance</button>`); break;
      case 'abort-confirm': stopTimer(true); await Store.clearDraft(); closeSheet(); go('home'); break;

      // ---- log de série ----
      case 'muscle':
        selectedMuscle=el.dataset.id;
        const cursor=document.querySelector('.volume-cursor');
        const sets=Number(el.querySelector('.count').textContent);
        cursor.hidden=false;
        cursor.querySelector('b').textContent=selectedMuscle+' · '+sets+' série'+(sets>1?'s':'');
        cursor.querySelector('i').style.left=Math.min(100,sets/26*100)+'%';
        document.querySelectorAll('.eq-body g').forEach(g=>g.classList.toggle('selected',g.dataset.muscle===selectedMuscle));
        document.querySelectorAll('.vol-row').forEach(row=>row.setAttribute('aria-pressed',String(row===el)));
        break;
      case 'adjust': adjust(el); break;
      case 'show-list': if(timer)compactTimer(true); listMode = !listMode; render(); window.scrollTo(0,0); break;
      case 'focus-ex': focusBlock=d.blocks[+el.dataset.b]; listMode=false; render(true);window.scrollTo(0,0);break;
      case 'toggle-set': {
        const b = +el.dataset.b, s = +el.dataset.s; const set = d.blocks[b].sets[s];
        if(!set.done && ['weight','reps','rir'].some(f=>{
          const v=set[f]; return v!=null && v!=='' && (!Number.isFinite(Number(v)) || Number(v)<0 || (f!=='weight'&&!Number.isInteger(Number(v))) || (f==='reps'&&Number(v)<1));
        })) return toast('Vérifie la charge, les répétitions et le RIR.');
        if (el.disabled) return;
        set.done = !set.done;
        if(!set.done && timer?.exId===d.blocks[b].exId)stopTimer(true);
        if (set.done) {
          const blk = d.blocks[b]; const ex = S().ex(blk.exId);
          const last = Logic.lastOccurrence(blk.exId);
          // Charge vide sur un exercice chargé : on reprend celle de la dernière fois (affichée en
          // filigrane) ; sans référence, on ne valide pas — une série à 0 kg fausse volume et records.
          if ((set.weight == null || set.weight === '') && ex.equipment !== 'poids du corps') {
            const prev = referenceSet(last, blk, s)?.weight;
            if (prev) set.weight = prev;
            else {
              set.done = false;
              const inp = document.querySelector(`input[data-b="${b}"][data-s="${s}"][data-f="weight"]`);
              if (inp) { if (inp.animate && !reducedMotion()) inp.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 }); inp.focus(); }
              toast('Indique la charge avant de valider.'); return;
            }
          }
          if (set.reps == null || set.reps === '') set.reps = ex.repMin;
          const rest = Logic.restFor(ex);
          armSound();
          // Record battu ? Annoncé à l'instant de la série, une seule fois par palier.
          let prLabel = null, record = null;
          const previousSeen={...blk.prSeen};
          if (last && set.type !== 'warm') {
            const norm = blk.sets.map(x => ({ weight: num(x.weight), reps: num(x.reps), done: !!x.done, type: x.type || 'normal' }));
            blk.prSeen = blk.prSeen || {};
            for (const pr of Logic.prForEntry(blk.exId, norm, d.startedAt)) {
              if (!(pr.value > (blk.prSeen[pr.kind] || 0))) continue;
              record ||= pr; blk.prSeen[pr.kind] = pr.value; prLabel = prLabel || (pr.label.replace('.',',') + (pr.kind==='weight' && pr.previous?' · Ancien record '+fmt1(pr.previous)+' kg':''));
            }
          }
          el.disabled=true;
          try { await Store.saveDraft(); } catch { blk.prSeen=previousSeen;set.done=false;el.disabled=false;toast('Série non enregistrée. Réessaie.');return; }
          if (route!=='session'||d!==S().draft) return;
          if(timer)stopTimer(true);
          if(blk.pair && set.type!=='warm') focusBlock=null;
          render();
          if (!listMode) window.scrollTo(0,0);
          const origin = stampSet(b, s);
          const allDone = d.blocks.every(bl => bl.sets.every(x => x.done));
          // Pas de repos après un échauffement ni après la toute dernière série.
          if (set.type === 'warm' || allDone) {
            if (prLabel) toast(prLabel, 'pr');
            else if (allDone) toast('Dernière série validée. Tu peux terminer la séance.');
            return;
          }
          const other = blk.pair && d.blocks.find(x => x !== blk && x.pair === blk.pair);
          if (other) {
            const work = x => x.sets.filter(st => st.type !== 'warm');
            const partner = work(other)[work(blk).indexOf(set)];
            if (partner && !partner.done) {
              const j = d.blocks.indexOf(other), next = other.sets.indexOf(partner);
              if (!listMode) { focusBlock=other; render(true); }
              const row = document.querySelector(`.set-check[data-b="${j}"][data-s="${next}"]`)?.closest('.set-row');
              row?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'instant' : 'smooth' });
              toast((prLabel ? prLabel + ' · ' : '') + 'Enchaîne avec ' + S().ex(other.exId).name);
              return;
            }
          }
          startTimer(rest, ex.id, origin, prLabel, record);
          return;
        }
        await Store.saveDraft(); render(); break;
      }
      case 'add-set': { const b = +el.dataset.b; const last = d.blocks[b].sets[d.blocks[b].sets.length - 1]; d.blocks[b].sets.push({ weight: last ? last.weight : '', reps: '', rir: '', done: false, type: 'normal' }); await Store.saveDraft(); render(); break; }
      case 'del-set': { const b = +el.dataset.b; if (d.blocks[b].sets.length > 1) d.blocks[b].sets.pop(); await Store.saveDraft(); render(); break; }
      case 'superset': {
        const i = +el.dataset.b, block = d.blocks[i], next = d.blocks[i + 1];
        if (block.pair) {
          const id = block.pair;
          d.blocks.forEach(x => { if (x.pair === id) delete x.pair; });
        } else if (next && !next.pair) {
          block.pair = next.pair = Date.now();
        } else { toast('Dissocie d’abord la paire suivante.'); break; }
        await Store.saveDraft(); render(); break;
      }
      case 'move-ex': {
        const b = +el.dataset.b, j = b + (+el.dataset.dir);
        if (j < 0 || j >= d.blocks.length) break;
        const pairs = [d.blocks[b].pair, d.blocks[j].pair].filter(Boolean);
        if (pairs.length && d.blocks[b].pair !== d.blocks[j].pair) {
          toast('Dissocie la paire avant de déplacer cet exercice.'); break;
        }
        [d.blocks[b], d.blocks[j]] = [d.blocks[j], d.blocks[b]];
        await Store.saveDraft(); render(); break;
      }
      case 'ex-note': {
        const b = +el.dataset.b; const ex = S().ex(d.blocks[b].exId);
        openSheet(`<div class="grab"></div><h2>Note · ${esc(ex.name)}</h2>
          <p class="muted lead">Ressenti, réglage de la machine, douleur, rappel technique…</p>
          <textarea id="exnote" rows="4">${esc(d.blocks[b].note || '')}</textarea>
          <button class="btn primary block mt12" data-action="ex-note-save" data-b="${b}">Enregistrer la note</button>`);
        break;
      }
      case 'ex-note-save': { const b = +el.dataset.b; d.blocks[b].note = document.getElementById('exnote').value.trim(); await Store.saveDraft(); closeSheet(); render(); break; }

      // ---- types de séries ----
      case 'cycle-type': {
        const b = +el.dataset.b, s = +el.dataset.s; const order = ['normal', 'warm', 'drop', 'fail', 'amrap'];
        const set = d.blocks[b].sets[s]; set.type = order[(order.indexOf(set.type || 'normal') + 1) % order.length];
        await Store.saveDraft(); render(); break;
      }
      case 'warmup': {
        const b = +el.dataset.b; const blk = d.blocks[b]; const ex = S().ex(blk.exId);
        const firstWork = blk.sets.find(s => (s.type || 'normal') !== 'warm');
        const w = num(firstWork && firstWork.weight);
        const warm = Logic.warmupSets(w, ex.equipment);
        if (!warm.length) { openSheet('<div class="grab"></div><div class="empty"><div class="big">Charge de travail manquante</div>Renseigne d’abord le poids de ta première série pour générer l’échauffement.</div><button class="btn primary block" data-action="close-sheet">OK</button>'); break; }
        blk.sets = warm.concat(blk.sets); await Store.saveDraft(); render(); break;
      }
      case 'plates': {
        const b = +el.dataset.b; const blk = d.blocks[b]; const ex = S().ex(blk.exId);
        const firstWork = blk.sets.find(s => (s.type || 'normal') !== 'warm') || blk.sets[0];
        openPlateSheet(num(firstWork && firstWork.weight) || 0, ex); break;
      }
      case 'recap-continue': {
        const nEl = document.getElementById('recap-note'); sessionNote = nEl ? nEl.value.trim() : '';
        if (recapContinue && !el.disabled) {
          el.disabled=true;
          try { await recapContinue(); } finally { el.disabled=false; }
        }
        break;
      }
      case 'session-detail': openSessionDetail(+el.dataset.id); break;
      case 'session-delete': {
        const id = +el.dataset.id;
        await Store.deleteSession(id);
        S().sessions = S().sessions.filter(s => s.id !== id);
        closeSheet(); render(); break;
      }
      case 'ex-progress': openExProgress(el.dataset.id); break;
      case 'lib-tab': { const order = ['prog', 'seances', 'exos']; enterDir = Math.sign(order.indexOf(el.dataset.tab) - order.indexOf(libTab)); libTab = el.dataset.tab; render(true, true); window.scrollTo(0, 0); break; }
      case 'preview-session': openSessionPreview(el.dataset.id); break;
      case 'bump': case 'do-session': { await Store.bumpToFront(el.dataset.id); closeSheet(); go('home'); break; }
      case 'one-rm': openOneRM('', '', 'barre'); break;
      case 'one-rm-ex': { const ser = Logic.e1rmSeries(el.dataset.id); const top = ser.length ? ser[ser.length - 1].top : {}; const ex = S().ex(el.dataset.id); openOneRM(top.weight ?? '', top.reps ?? '', ex ? ex.equipment : 'barre'); break; }

      // ---- onboarding ----
      case 'onb-next': onb.step++; showOnboard(); break;
      case 'onb-back': onb.step--; showOnboard(); break;
      case 'onb-skip': { S().settings.onboarded = true; await Store.saveSettings(); onb = null; closeOnboard(); go('home'); break; }
      case 'onb-goal': onb.goal = el.dataset.v; showOnboard(); break;
      case 'onb-exp': onb.experience = el.dataset.v; showOnboard(); break;
      case 'onb-mode': onb.mode = +el.dataset.v; showOnboard(); break;
      case 'onb-day': { const dd = +el.dataset.d; const i = onb.planDays.indexOf(dd); if (i >= 0) onb.planDays.splice(i, 1); else onb.planDays.push(dd); showOnboard(); break; }
      case 'onb-finish': await finishOnboarding(); break;

      // ---- suivi corporel ----
      case 'body-add': openBodySheet(); break;
      case 'illu-zoom': openIlluZoom(el.dataset.id); break;
      case 'principles': openPrinciples(); break;
      case 'profile-open': openProfileSheet(); break;
      case 'profile-goal': { S().settings.profile = S().settings.profile || {}; S().settings.profile.goal = el.dataset.v; await Store.saveSettings(); el.parentElement.querySelectorAll('.onb-pick').forEach(x => x.classList.toggle('on', x === el)); render(); break; }
      case 'body-save': await saveBodyForm(); break;

      // ---- objectifs ----
      case 'energy-add': openEnergyAdd(); break;
      case 'energy-save': await energySave(el.dataset.mode); break;
      case 'energy-settings': openEnergySettings(); break;
      case 'energy-source': { S().settings.energy = Object.assign(Energy.settings(), { source: el.dataset.v }); await Store.saveSettings(); render(); openEnergySettings(); break; }
      case 'energy-factor': { S().settings.energy = Object.assign(Energy.settings(), { activity: +el.dataset.v }); await Store.saveSettings(); render(); el.parentElement.querySelectorAll('.onb-pick').forEach(x => x.classList.toggle('on', x === el)); break; }
      case 'energy-health': openHealthGuide(); break;
      case 'energy-paste': {
        let txt = null;
        try { txt = await navigator.clipboard.readText(); } catch (err) { txt = null; }
        if (txt == null) { toast('Accès au presse-papiers refusé : colle le texte dans le champ.'); if (!document.getElementById('en-paste')) openHealthGuide(); break; }
        handleSyncText(txt, 'clipboard'); break;
      }
      case 'energy-paste-text': handleSyncText((document.getElementById('en-paste') || {}).value, 'clipboard'); break;
      case 'energy-sync-ok': { if (!pendingSync) break; const k = await Energy.ingest(Object.assign({ source: 'sante' }, pendingSync)); pendingSync = null; closeSheet(); render(); toast(`Données du ${DAY_LABEL(k)} enregistrées.`); break; }

      case 'goal-new': openGoalNew(); break;
      case 'goal-type': openGoalForm(el.dataset.v); break;
      case 'goal-create': await goalCreate(); break;
      case 'goal-open': openGoalDetail(el.dataset.id); break;
      case 'goal-duo': {
        const g = Goals.create('freq', { perWeek: +el.dataset.per, weeks: +el.dataset.weeks });
        S().goals.push(g); await Store.saveGoals(); closeSheet(); render(); toast('Duo en place.'); break;
      }
      case 'goal-extend': {
        const g = S().goals.find(x => x.id === el.dataset.id); if (!g) break;
        const from = Math.max(Date.now(), g.deadline ? new Date(g.deadline).getTime() : 0);
        if (Goals.isProcess(g) && !g.deadline) g.weeks += 4; else g.deadline = new Date(from + 28 * 864e5).toISOString();
        await Store.saveGoals(); render(); openGoalDetail(g.id); toast(Goals.isProcess(g) && !g.deadline ? '4 semaines de plus.' : 'Échéance repoussée de 4 semaines.'); break;
      }
      case 'goal-adjust': {
        const g = S().goals.find(x => x.id === el.dataset.id); const v = num(document.getElementById('gd-target').value);
        if (!g || v == null || v <= 0) break;
        if (g.type === 'lift' && v <= g.base) { toast('La cible doit dépasser ta valeur de départ.'); break; }
        g.target = v; if (g.type === 'weight') { S().settings.profile = S().settings.profile || {}; S().settings.profile.targetWeightKg = v; await Store.saveSettings(); }
        await Store.saveGoals(); render(); openGoalDetail(g.id); toast('Cible ajustée.'); break;
      }
      case 'goal-archive': {
        const g = S().goals.find(x => x.id === el.dataset.id); if (!g) break;
        g.archived = true; await Store.saveGoals(); closeSheet(); render(); toast('Objectif archivé.'); break;
      }
      case 'goal-delete': {
        if (el.dataset.confirm !== '1') { el.dataset.confirm = '1'; el.textContent = 'Confirmer'; el.classList.add('danger'); break; }
        S().goals = S().goals.filter(x => x.id !== el.dataset.id); await Store.saveGoals(); closeSheet(); render(); toast('Objectif supprimé.'); break;
      }
      case 'goal-next': {
        const g = S().goals.find(x => x.id === el.dataset.id); if (!g) break;
        openGoalForm(g.type, g.type === 'lift' ? { exId: g.exId, metric: g.metric } : g.type === 'volume' ? { muscle: g.muscle } : {}); break;
      }

      // ---- plans "si-alors" ----
      case 'add-plan': openPlanSheet(); break;
      case 'plan-day-toggle': el.classList.toggle('on'); break;
      case 'plan-create': {
        const sheet = document.getElementById('sheet');
        const days = [...sheet.querySelectorAll('.day-chip.on')].map(x => +x.dataset.d);
        if (!days.length) { sheet.querySelector('#plan-days').classList.add('shake'); break; }
        const time = sheet.querySelector('#plan-time').value || '18:00';
        const anchor = sheet.querySelector('#plan-anchor').value.trim();
        const plans = S().settings.plans || (S().settings.plans = []);
        days.forEach(dd => plans.push({ id: 'p' + dd + '_' + Date.now() + Math.random().toString(36).slice(2, 5), day: dd, time, anchor }));
        await Store.saveSettings(); scheduleReminder(); closeSheet(); render(); break;
      }
      case 'plan-remove': { S().settings.plans = (S().settings.plans || []).filter(p => p.id !== el.dataset.id); await Store.saveSettings(); scheduleReminder(); render(); break; }

      // ---- substitution ----
      case 'substitute': {
        const b = +el.dataset.b; const cur = S().ex(d.blocks[b].exId);
        const alts = Logic.substitutes(d.blocks[b].exId);
        openSheet(`<div class="grab"></div><h2>Remplacer ${esc(cur.name)}</h2>
          <p class="muted lead">Même muscle (${esc(cur.musclePrimary)}), mouvement proche, autre matériel${cur.elbowSensitive ? ', coude-safe' : ''}.</p>
          ${alts.length ? alts.map(x => `<div class="sub-alt">${ILLU.forEx(x)}<div class="grow"><div class="ex-title fs14">${esc(x.name)}</div><div class="ex-meta">${esc(x.equipment)} · ${esc(x.musclePrimary)}</div></div><div style="display:flex;flex-direction:column;gap:6px"><button class="btn sm primary" data-action="sub-once" data-b="${b}" data-id="${x.id}">Cette séance</button><button class="btn sm steel" data-action="sub-perm" data-b="${b}" data-id="${x.id}">Définitif</button></div></div>`).join('') : '<div class="empty">Aucune alternative pertinente trouvée dans la bibliothèque.</div>'}`);
        break;
      }
      case 'sub-once': { const b = +el.dataset.b; const from = d.blocks[b].exId; d.blocks[b].substitutedFrom = from; d.blocks[b].exId = el.dataset.id; await Store.saveDraft(); closeSheet(); render(); break; }
      case 'sub-perm': {
        const b = +el.dataset.b; const from = d.blocks[b].exId; const to = el.dataset.id;
        d.blocks[b].substitutedFrom = from; d.blocks[b].exId = to;
        // propage aux prochaines occurrences dans le template du programme actif
        const t = Store.currentOrder().find(x => x.id === d.templateId);
        if (t) { const blk = t.blocks.find(x => x.exId === from); if (blk) blk.exId = to; await Store.saveProgram(); }
        await Store.saveDraft(); closeSheet(); render(); break;
      }

      // ---- cardio finisher ----
      case 'toggle-cardio': d.cardio.done = !d.cardio.done; await Store.saveDraft(); render(); break;

      // ---- finir ----
      case 'finish': {
        if (!d.blocks.some(b => b.sets.some(s => s.done))) { openSheet('<div class="grab"></div><div class="empty"><div class="big">Aucune série validée</div>Valide au moins une série avant de terminer.</div><button class="btn primary block" data-action="close-sheet">OK</button>'); break; }
        await finishSession(); break;
      }

      // ---- timer ----
      case 'rest-size':
        if (route!=='session') go('session');
        compactTimer(!timer?.node.classList.contains('compact'));
        break;
      case 'timer-add': if (timer) { timer.endAt += 30000; timer.remaining += 30; timer.total += 30; paintTimer(); } break;
      case 'timer-skip': stopTimer(); break;
      case 'timer-save-rest': {
        if (!timer || !timer.exId) break;
        const ex = S().ex(timer.exId); if (!ex) break;
        ex.restSec = timer.total; await Store.saveExercise(ex);
        toast(`Repos de ${Math.floor(timer.total / 60)}:${String(timer.total % 60).padStart(2, '0')} mémorisé pour ${ex.name}.`);
        break;
      }

      // ---- banners ----
      case 'apply-deload': {
        const dl = S().settings.deload; dl.active = true; dl.activeUntil = new Date(Date.now() + 7 * 864e5).toISOString(); dl.lastDeloadDate = new Date().toISOString(); dl.snoozeUntil = null;
        await Store.saveSettings(); go(route === 'more' ? 'more' : 'home'); break;
      }
      case 'dismiss-deload': { S().settings.deload.snoozeUntil = new Date(Date.now() + 7 * 864e5).toISOString(); await Store.saveSettings(); go('home'); break; }
      case 'to-4day': await Store.setMode(4); go('home'); break;
      case 'dismiss-fatigue': { // marquer les check-ins vus pour ne plus proposer immédiatement
        S().sessions.filter(s => s.checkin).slice(-2).forEach(s => s.checkin._seen = true);
        for (const s of S().sessions.slice(-2)) await Store.saveSession(s); go('home'); break; }

      // ---- bibliothèque ----
      case 'all-moves': case 'my-moves': exploring = el.dataset.action === 'all-moves'; render(); break;
      case 'move-download': await downloadMoves(); break;
      case 'move-more': limit += 24; refreshMoves(); break;
      case 'move-info': movementInfo(REP_MOVES.get(el.dataset.id)); break;
      case 'move-add': openSheet(exerciseForm(null, REP_MOVES.get(el.dataset.id))); break;
      case 'new-exercise': openSheet(exerciseForm(null)); break;
      case 'edit-exercise': openSheet(exerciseForm(S().ex(el.dataset.id))); break;
      case 'sound': break; // géré dans onChange
      case 'pattern-change': break; // géré dans onChange
      case 'save-exercise': await saveExerciseForm(el.dataset.id); break;
      case 'archive-exercise': { const ex = S().ex(el.dataset.id); ex.archived = !ex.archived; await Store.saveExercise(ex); closeSheet(); render(); break; }

      // ---- mode / réglages ----
      case 'mode': await Store.setMode(+el.dataset.mode); render(); break;
      case 'set-program': {
        const r = await Store.setProgram(el.dataset.id);
        if (r === 'empty') { toast('Ajoute au moins une séance à ce programme avant de l’activer.'); break; }
        closeSheet(); render(); break;
      }
      case 'prog-create': {
        openSheet(`<h2>Créer mon programme</h2>
          <p class="muted lead">Tu y ajouteras ensuite tes séances, avec les exercices de ton choix.</p>
          <label class="field"><span>Nom du programme</span><input id="np-name" placeholder="ex. Mon split maison"></label>
          <button class="btn primary block mt14" data-action="prog-create-do">Créer</button>`);
        break;
      }
      case 'prog-create-do': {
        const name = (document.getElementById('np-name').value || '').trim();
        const id = await Store.createProgram(name || 'Mon programme');
        closeSheet(); progEdit = null; pendingProgram = id; go('program');
        toast('Programme créé — ajoute ta première séance.'); break;
      }
      case 'prog-edit': { pendingProgram = el.dataset.id; progEdit = null; go('program'); break; }
      case 'prog-delete': {
        const id = el.dataset.id;
        openSheet(`<h2>Supprimer ce programme ?</h2><p class="muted lead">Ses séances seront perdues. Ton historique d’entraînement, lui, reste intact.</p>
          <button class="btn block" data-action="close-sheet">Annuler</button>
          <button class="btn danger block mt8" data-action="prog-delete-do" data-id="${esc(id)}">Supprimer</button>`);
        break;
      }
      case 'prog-delete-do': { await Store.deleteProgram(el.dataset.id); closeSheet(); go('train'); toast('Programme supprimé.'); break; }
      case 'tpl-new': {
        openSheet(`<h2>Nouvelle séance</h2>
          <label class="field"><span>Nom</span><input id="nt-name" placeholder="ex. Haut du corps A"></label>
          <label class="field mt10"><span>Type d’entraînement</span><select id="nt-code">${Object.keys(CODE_LABEL).map(c => `<option value="${c}">${esc(CODE_LABEL[c])}</option>`).join('')}<option value="PERSO">Séance personnalisée</option></select></label>
          <label class="field mt10"><span>Focus (optionnel)</span><input id="nt-focus" placeholder="ex. Pecs · dos"></label>
          <button class="btn primary block mt14" data-action="tpl-new-do">Créer la séance</button>`);
        break;
      }
      case 'tpl-new-do': {
        const pid = pendingProgram || S().settings.programId;
        const id = await Store.addTemplate(pid, { name: (document.getElementById('nt-name').value || '').trim() || 'Nouvelle séance',
          code: document.getElementById('nt-code').value, focus: (document.getElementById('nt-focus').value || '').trim() });
        closeSheet(); progEdit = id; render(); toast('Séance créée — ajoute tes exercices.'); break;
      }
      case 'tpl-dup': { await Store.duplicateTemplate(pendingProgram || S().settings.programId, el.dataset.id); render(); toast('Séance dupliquée.'); break; }
      case 'tpl-del': {
        const id = el.dataset.id;
        openSheet(`<h2>Supprimer cette séance ?</h2><p class="muted lead">Elle disparaît du programme. Les séances déjà loggées restent dans ton historique.</p>
          <button class="btn block" data-action="close-sheet">Annuler</button>
          <button class="btn danger block mt8" data-action="tpl-del-do" data-id="${esc(id)}">Supprimer</button>`);
        break;
      }
      case 'tpl-del-do': { await Store.removeTemplate(pendingProgram || S().settings.programId, el.dataset.id); closeSheet(); progEdit = null; render(); break; }
      case 'tpl-rename': {
        const t = Store.templateById(el.dataset.id);
        openSheet(`<h2>Renommer</h2>
          <label class="field"><span>Nom</span><input id="rt-name" value="${esc(t.name)}"></label>
          <label class="field mt10"><span>Focus</span><input id="rt-focus" value="${esc(t.focus || '')}"></label>
          <button class="btn primary block mt14" data-action="tpl-rename-do" data-id="${esc(t.id)}">Enregistrer</button>`);
        break;
      }
      case 'tpl-rename-do': {
        const t = Store.templateById(el.dataset.id);
        t.name = (document.getElementById('rt-name').value || '').trim() || t.name;
        t.focus = (document.getElementById('rt-focus').value || '').trim();
        await Store.saveProgram(); closeSheet(); render(); break;
      }
      case 'prog-detail': openProgramDetail(el.dataset.id); break;
      case 'enable-reminder': await enableReminder(); break;
      case 'export': await doExport(); break;
      case 'import': doImport(); break;
      case 'restore-confirm': {
        if (!pendingRestore || el.disabled) break;
        el.disabled = true;
        try {
          await Store.restore(pendingRestore);
          location.reload();
        } catch {
          el.disabled = false;
          toast('Restauration impossible. Les données existantes sont conservées.');
        }
        break;
      }
      case 'check-updates': await checkUpdates(); break;
      case 'reset': openSheet('<div class="grab"></div><h2>Réinitialiser ?</h2><p class="muted lead">Tout l’historique, le programme et les réglages seront effacés. Pense à exporter avant.</p><button class="btn block" data-action="close-sheet">Annuler</button><button class="btn danger block mt8" data-action="reset-confirm">Tout effacer</button>'); break;
      case 'reset-confirm': { indexedDB.deleteDatabase('chrono-musculation'); location.reload(); break; }

      // ---- éditeur programme ----
      case 'edit-template': progEdit = el.dataset.id; render(); break;
      case 'prog-back': progEdit = null; render(); break;
      case 'tpl-up': case 'tpl-down': { const t = Store.templateById(progEdit); const i = +el.dataset.i; const j = a === 'tpl-up' ? i - 1 : i + 1; [t.blocks[i], t.blocks[j]] = [t.blocks[j], t.blocks[i]]; await Store.saveProgram(); render(); break; }
      case 'tpl-sets-plus': { const t = Store.templateById(progEdit); t.blocks[+el.dataset.i].sets++; await Store.saveProgram(); render(); break; }
      case 'tpl-sets-minus': { const t = Store.templateById(progEdit); const b = t.blocks[+el.dataset.i]; if (b.sets > 1) b.sets--; await Store.saveProgram(); render(); break; }
      case 'tpl-remove': { const t = Store.templateById(progEdit); t.blocks.splice(+el.dataset.i, 1); await Store.saveProgram(); render(); break; }
      case 'tpl-add': {
        lastPickQuery = '';
        const t = Store.templateById(progEdit);
        openSheet(`<h2>Ajouter à ${esc(t.name)}</h2>
          <input id="pick-q" placeholder="Rechercher un exercice ou un muscle…" data-action="pick-search" class="mt12">
          <div id="pick-list" class="mt10">${pickList('')}</div>`);
        break;
      }
      case 'tpl-add-do': { const t = Store.templateById(progEdit); t.blocks.push({ exId: el.dataset.id, sets: 3 }); await Store.saveProgram(); closeSheet(); render(); break; }
    }
  }

  // inputs / selects / ranges
  async function onChange(e) {
    const t = e.target; const d = S().draft;
    if (t.dataset.b != null && t.dataset.f) { // sets de séance
      if(t.dataset.f==='weight') {
        t.style.setProperty('--chars',t.value.length);
        t.closest('label')?.style.setProperty('--digits',(t.value||t.placeholder).length);
      }
      d.blocks[+t.dataset.b].sets[+t.dataset.s][t.dataset.f] = t.value.replace(',', '.'); await Store.saveDraft(); return;
    }
    if (t.dataset.action === 'pattern-change' || t.id === 'f-muscle' || t.id === 'f-illu') {
      const p = document.getElementById('f-pattern').value, m = document.getElementById('f-muscle').value;
      const box = document.getElementById('form-illu'); const il = document.getElementById('f-illu');
      if (box) box.innerHTML = ILLU.forEx({ id: box.dataset.id, pattern: p, musclePrimary: m, illu: il ? il.value : '' }); return;
    }
    if (t.dataset.action === 'energy-date') { openEnergyAdd(t.value); return; }
    if (t.dataset.action === 'goal-refill') { openGoalForm('lift', { exId: document.getElementById('gf-ex').value, metric: document.getElementById('gf-metric').value }); return; }
    switch (t.dataset.action) {
      case 'move-search': case 'move-category':
        if (t.dataset.action === 'move-search') {
          if (query === t.value) break;
          query = t.value;
        } else category = t.value;
        limit = 24; refreshMoves(); break;
      case 'lib-search': if (t.value === libFilter) break; libFilter = t.value; { const cur = document.activeElement; render(); const ni = app().querySelector('[data-action="lib-search"]'); if (ni) { ni.focus(); ni.setSelectionRange(ni.value.length, ni.value.length); } } break;
      case 'cardio-dur': d.cardio.duration = +t.value; document.getElementById('cardio-dur-val').textContent = t.value; await Store.saveDraft(); break;
      case 'sound': try { localStorage.setItem('chrono-sound', t.checked ? 'on' : 'off'); } catch (err) {} if (t.checked) { armSound(); beep(); } break;
      case 'cardio-incline': d.cardio.incline = +t.value; await Store.saveDraft(); break;
      case 'cardio-speed': d.cardio.speed = +t.value; await Store.saveDraft(); break;
      case 'increment': S().settings.increments[t.dataset.k] = +t.value || 1; await Store.saveSettings(); break;
      case 'rest': S().settings.restByRole[t.dataset.k] = +t.value || 60; await Store.saveSettings(); break;
      case 'reminder-time': S().settings.reminderTime = t.value; await Store.saveSettings(); break;
      case 'onb-inc': if (onb) onb.increments[t.dataset.k] = +t.value || 1; break;
      case 'onb-weight': if (onb) onb.weight = t.value; break;
      case 'onb-height': if (onb) onb.height = t.value; break;
      case 'profile': {
        const p = S().settings.profile = S().settings.profile || {}; const k = t.dataset.k;
        // bornes plausibles : une valeur hors bornes est ignorée plutôt que de fausser les calculs
        const lim = { heightCm: [120, 230], targetWeightKg: [30, 250], bodyFatPct: [3, 60], birthYear: [1920, new Date().getFullYear() - 12] };
        if (k === 'sex') p.sex = t.value || undefined;
        else { const v = num(t.value); if (v == null) delete p[k]; else if (lim[k] && (v < lim[k][0] || v > lim[k][1])) { toast('Valeur hors des bornes plausibles, ignorée.'); t.value = p[k] ?? ''; break; } else p[k] = k === 'birthYear' || k === 'heightCm' ? Math.round(v) : v; }
        if (k === 'targetWeightKg' && p.targetWeightKg != null) { const wg = (S().goals || []).find(g => g.type === 'weight' && !g.archived && !g.achievedAt); if (wg) { wg.target = p.targetWeightKg; await Store.saveGoals(); } }
        await Store.saveSettings(); render(); break;
      }
      case 'onb-time': if (onb) onb.planTime = t.value; break;
      case 'barweight': S().settings.barWeight = +t.value || 20; await Store.saveSettings(); break;
      case 'plates-setting': S().settings.plates = t.value.split(',').map(x => parseFloat(x.trim())).filter(x => x > 0).sort((a, b) => b - a); await Store.saveSettings(); break;
      case 'plate-target': { const out = document.getElementById('plate-out'); if (out) out.innerHTML = plateHTML(t.value); break; }
      case 'pick-search': {
        if (t.value === lastPickQuery) break; // évite de détruire l'élément qu'on est en train de toucher
        lastPickQuery = t.value;
        const out = document.getElementById('pick-list'); if (out) out.innerHTML = pickList(t.value);
        break;
      }
      case 'orm': { const out = document.getElementById('orm-out'); if (out) out.innerHTML = ormTable(document.getElementById('orm-w').value, document.getElementById('orm-r').value, document.getElementById('orm-eq').value); break; }
    }
  }

  async function saveExerciseForm(id) {
    const g = (x) => document.getElementById(x);
    const name = g('f-name').value.trim(); if (!name) { g('f-name').focus(); return; }
    if (!g('f-muscle').value) { g('f-muscle').focus(); return toast('Choisis le groupe musculaire à suivre.'); }
    const existing = id ? S().ex(id) : null;
    const ex = existing || { id: 'cust_' + Date.now(), custom: true, archived: false };
    ex.name = name;
    ex.musclePrimary = g('f-muscle').value;
    ex.equipment = g('f-equip').value;
    ex.pattern = g('f-pattern').value;
    ex.illu = g('f-illu') ? g('f-illu').value : (ex.illu || '');
    ex.repMin = +g('f-repmin').value || 8;
    ex.repMax = +g('f-repmax').value || ex.repMin;
    ex.role = g('f-role').value;
    { const r = parseInt(g('f-rest').value, 10); ex.restSec = (r > 0 ? r : null); }
    ex.biomech = g('f-bio').value.trim();
    ex.tips = g('f-tips').value.split('\n').map(s => s.trim()).filter(Boolean);
    ex.elbowSensitive = g('f-elbow').checked;
    ex.elbowUnsafe = g('f-unsafe').checked;
    ex.muscleSecondary = ex.muscleSecondary || [];
    await Store.saveExercise(ex);
    if (!existing) { S().exercises.push(ex); exploring = false; libFilter = ''; }
    closeSheet(); render();
  }

  // ---- mises à jour ----
  async function checkUpdates() {
    if (!('serviceWorker' in navigator)) { location.reload(); return; }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) reg.waiting.postMessage('SKIP_WAITING'); // demander l’activation
      }
      setTimeout(() => { if (!window.updateReady && !reg?.installing) toast('Tu es déjà à jour ✓ · version ' + (window.APP_VERSION || '')); }, 2500);
    } catch (e) { toast('Vérification impossible. Réessaie avec une connexion.'); }
  }

  // ---- notifications ----
  async function enableReminder() {
    if (!('Notification' in window)) { toast('Les notifications ne sont pas disponibles sur ce navigateur.'); return; }
    let perm = Notification.permission;
    if (perm === 'default') perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Autorise les notifications dans les réglages de ton téléphone pour recevoir le rappel.'); return; }
    if (!(S().settings.plans && S().settings.plans.length) && !S().settings.reminderTime) { toast('Ajoute d’abord un plan pour programmer un rappel.'); return; }
    scheduleReminder();
    render();
    // illustrations du catalogue mises en cache pour le hors-ligne, après le premier rendu
    setTimeout(() => ILLU.warm(S().exercises.filter(e => !e.archived)), 2500);
  }
  const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  // Prochaine occurrence d'un plan "si-alors" (ou repli sur l'ancien rappel quotidien).
  function nextPlanDate() {
    const now = new Date(); const plans = S().settings.plans || [];
    if (!plans.length) {
      const time = S().settings.reminderTime; if (!time) return null;
      const [h, m] = time.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0);
      if (d <= now) d.setDate(d.getDate() + 1); return { date: d, plan: null };
    }
    const cur = (now.getDay() + 6) % 7; // lundi = 0
    let best = null;
    for (const p of plans) {
      const [h, m] = p.time.split(':').map(Number);
      const d = new Date(now); d.setDate(now.getDate() + ((p.day - cur + 7) % 7)); d.setHours(h, m, 0, 0);
      if (d <= now) d.setDate(d.getDate() + 7);
      if (!best || d < best.date) best = { date: d, plan: p };
    }
    return best;
  }
  let reminderTimeout = null;
  function scheduleReminder() {
    if (reminderTimeout) clearTimeout(reminderTimeout);
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const nx = nextPlanDate(); if (!nx) return;
    const delay = Math.min(nx.date - new Date(), 2 ** 31 - 1);
    reminderTimeout = setTimeout(() => {
      const t = Store.todayTemplate();
      const body = nx.plan && nx.plan.anchor ? `${t.name} · ${nx.plan.anchor}` : `${t.name} · ${t.focus}`;
      try { new Notification('Séance prévue', { body, tag: 'plan' }); } catch (e) {}
      scheduleReminder();
    }, Math.max(0, delay));
  }

  // =====================================================================
  //  ONBOARDING express — une question par écran (levier d'adhérence 2026)
  // =====================================================================
  let onb = null;
  const ONB_STEPS = 6;
  let onbShown = null;
  function startOnboarding() {
    onb = { step: 0, goal: null, experience: null, mode: 6, weight: '', planTime: '18:00',
      increments: { ...S().settings.increments }, planDays: [] };
    showOnboard();
  }
  function showOnboard() {
    let el = document.getElementById('onboard');
    if (!el) { el = document.createElement('div'); el.id = 'onboard'; el.className = 'onboard'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Configuration initiale'); document.body.appendChild(el); }
    el.innerHTML = onboardStep();
    // continuité spatiale : la carte n'entre (dans le sens de la marche) que si l'étape change
    const card = el.firstElementChild;
    if (card && onbShown !== onb.step) { card.classList.add('enter'); card.dataset.dir = onbShown == null ? 0 : Math.sign(onb.step - onbShown); }
    onbShown = onb.step;
    syncOverlayState();
  }
  function closeOnboard() { const el = document.getElementById('onboard'); if (el) el.remove(); syncOverlayState(); }

  function onboardStep() {
    const dots = Array.from({ length: ONB_STEPS }, (_, i) => `<span class="odot ${i === onb.step ? 'on' : ''} ${i < onb.step ? 'past' : ''}"></span>`).join('');
    const nav = (nextLabel, canNext = true) => `
      <div class="onb-nav">
        ${onb.step > 0 ? '<button class="btn ghost" data-action="onb-back">Retour</button>' : '<button class="btn ghost" data-action="onb-skip">Passer l’intro</button>'}
        <button class="btn primary" data-action="${onb.step === ONB_STEPS - 1 ? 'onb-finish' : 'onb-next'}" ${canNext ? '' : 'disabled'}>${nextLabel}</button>
      </div>`;
    const pick = (action, val, cur, label, sub) => `<button class="onb-pick ${cur === val ? 'on' : ''}" aria-pressed="${cur===val}" data-action="${action}" data-v="${val}"><b>${label}</b>${sub ? `<span>${sub}</span>` : ''}</button>`;

    let body = '';
    if (onb.step === 0) {
      body = `<div class="welcome-landscape" aria-hidden="true"></div>
        <h2>Bienvenue dans Chronographe</h2>
        <p class="onb-lead"><b>Ton journal reste sur ce téléphone.</b> Choisis ton objectif et ton rythme pour préparer ta première séance. Si tu recherches un produit par code-barres, ce code est envoyé à Open Food Facts.</p>
        ${nav('Commencer')}`;
    } else if (onb.step === 1) {
      body = `<div class="onb-eye">Ton objectif</div><h2>Où tu veux aller ?</h2>
        <div class="onb-list">
          ${pick('onb-goal', 'masse', onb.goal, 'Prise de masse', 'Gagner du muscle, surplus léger')}
          ${pick('onb-goal', 'recomp', onb.goal, 'Recomposition', 'Muscle + perte de gras')}
          ${pick('onb-goal', 'seche', onb.goal, 'Sèche', 'Perdre du gras, garder le muscle')}
        </div>${nav('Continuer', !!onb.goal)}`;
    } else if (onb.step === 2) {
      body = `<div class="onb-eye">Ton expérience</div><h2>Tu t’entraînes depuis…</h2>
        <div class="onb-list">
          ${pick('onb-exp', 'debutant', onb.experience, 'Débutant', 'Moins d’un an')}
          ${pick('onb-exp', 'intermediaire', onb.experience, 'Intermédiaire', '1 à 3 ans')}
          ${pick('onb-exp', 'avance', onb.experience, 'Avancé', 'Plus de 3 ans')}
        </div>${nav('Continuer', !!onb.experience)}`;
    } else if (onb.step === 3) {
      const inc = onb.increments;
      body = `<div class="onb-eye">Ta salle</div><h2>Incréments de charge</h2>
        <p class="onb-lead">Pour n’arrondir qu’à ce qui existe chez toi. On a mis des valeurs classiques.</p>
        <div class="onb-fields">
          <label class="field"><span>Haltères (kg)</span><input class="num" inputmode="decimal" data-action="onb-inc" data-k="haltère" value="${inc['haltère']}"></label>
          <label class="field"><span>Barre + disques (kg)</span><input class="num" inputmode="decimal" data-action="onb-inc" data-k="barre" value="${inc['barre']}"></label>
          <label class="field"><span>Machines (kg)</span><input class="num" inputmode="decimal" data-action="onb-inc" data-k="machine" value="${inc['machine']}"></label>
        </div>${nav('Continuer')}`;
    } else if (onb.step === 4) {
      body = `<div class="onb-eye">Ton rythme</div><h2>Combien de jours par semaine ?</h2>
        <div class="onb-list">
          ${pick('onb-mode', '6', String(onb.mode), '6 jours · PPL', 'Push/Pull/Legs A-B, 1 repos')}
          ${pick('onb-mode', '4', String(onb.mode), '4 jours · Upper/Lower', 'Plus de récupération')}
        </div>
        <div class="row mt14">
          <label class="field grow"><span>Poids (optionnel, kg)</span><input class="num" inputmode="decimal" data-action="onb-weight" value="${onb.weight}" placeholder="ex. 78"></label>
          <label class="field grow"><span>Taille (optionnel, cm)</span><input class="num" inputmode="numeric" data-action="onb-height" value="${onb.height || ''}" placeholder="ex. 178"></label>
        </div>
        ${nav('Continuer')}`;
    } else if (onb.step === 5) {
      body = `<div class="onb-eye">Ton plan</div><h2>Quand t’entraînes-tu ?</h2>
        <p class="onb-lead">Accrocher la séance à un moment fixe multiplie l’adhérence. Choisis tes jours et une heure.</p>
        <div class="onb-days">${DAY_NAMES.map((d, i) => `<button class="day-chip ${onb.planDays.includes(i) ? 'on' : ''}" data-action="onb-day" data-d="${i}">${d.slice(0, 3)}</button>`).join('')}</div>
        <label class="field mt14"><span>Heure</span><input type="time" data-action="onb-time" value="${onb.planTime}"></label>
        <p class="onb-mini">${onb.planDays.length ? `Rappel : « ${DAY_NAMES[onb.planDays[0]]} ${onb.planTime} — ta séance t’attend. »` : 'Tu pourras activer les rappels ensuite dans les réglages.'}</p>
        ${nav('Terminer')}`;
    }
    return `<div class="onb-card view"><div class="odots" role="progressbar" aria-label="Première ouverture" aria-valuemin="1" aria-valuemax="${ONB_STEPS}" aria-valuenow="${onb.step+1}">${dots}</div>${body}</div>`;
  }

  async function finishOnboarding() {
    const s = S().settings;
    s.increments = onb.increments;
    const hc = num(onb.height);
    s.profile = Object.assign({}, s.profile, { goal: onb.goal, experience: onb.experience, weight: num(onb.weight) }, hc >= 120 && hc <= 230 ? { heightCm: Math.round(hc) } : {});
    s.plans = onb.planDays.map(d => ({ id: 'p' + d + '_' + Date.now(), day: d, time: onb.planTime, anchor: '' }));
    s.onboarded = true;
    await Store.saveSettings();
    if (onb.mode !== S().settings.mode) await Store.setMode(onb.mode);
    if (num(onb.weight)) { const entry = { id: Date.now(), date: new Date().toISOString(), weight: num(onb.weight), measures: {} }; await Store.saveBody(entry); S().body.push(entry); }
    onb = null; closeOnboard(); go('home');
  }

  // =====================================================================
  //  Suivi corporel — ajout d'une mesure
  // =====================================================================
  function openBodySheet() {
    const last = (S().body || []).slice(-1)[0];
    const m = (last && last.measures) || {};
    openSheet(`<div class="grab"></div><h2>Nouvelle mesure</h2>
      <p class="muted lead">Tout reste en local. Le poids suffit ; les mensurations sont optionnelles.</p>
      <label class="field"><span>Poids de corps (kg)</span><input class="num" inputmode="decimal" id="bd-weight" value="${last && last.weight != null ? last.weight : ''}" placeholder="ex. 78.4"></label>
      <div class="row mt10">
        <label class="field grow"><span>Bras (cm)</span><input class="num" inputmode="decimal" id="bd-bras" value="${m.bras ?? ''}"></label>
        <label class="field grow"><span>Poitrine (cm)</span><input class="num" inputmode="decimal" id="bd-poitrine" value="${m.poitrine ?? ''}"></label>
      </div>
      <div class="row mt10">
        <label class="field grow"><span>Tour de taille (cm)</span><input class="num" inputmode="decimal" id="bd-taille" value="${m.taille ?? ''}"></label>
        <label class="field grow"><span>Cuisse (cm)</span><input class="num" inputmode="decimal" id="bd-cuisse" value="${m.cuisse ?? ''}"></label>
      </div>
      <button class="btn primary block mt16" data-action="body-save">Enregistrer la mesure</button>`);
  }
  async function saveBodyForm() {
    const g = (x) => num(document.getElementById(x).value);
    const measures = {}; for (const k of ['bras', 'poitrine', 'taille', 'cuisse']) { const v = g('bd-' + k); if (v != null) measures[k] = v; }
    const weight = g('bd-weight');
    if (weight == null && !Object.keys(measures).length) { closeSheet(); return; }
    const entry = { id: Date.now(), date: new Date().toISOString(), weight, measures };
    await Store.saveBody(entry); S().body.push(entry);
    closeSheet(); render();
  }

  function openPlanSheet() {
    openSheet(`<div class="grab"></div><h2>Nouveau plan « si-alors »</h2>
      <p class="muted lead">« Si [jour · heure], alors ta séance. » Choisis les jours :</p>
      <div class="onb-days" id="plan-days">${DAY_NAMES.map((d, i) => `<button class="day-chip" data-action="plan-day-toggle" data-d="${i}">${d.slice(0, 3)}</button>`).join('')}</div>
      <label class="field mt12"><span>Heure</span><input type="time" id="plan-time" value="18:00"></label>
      <label class="field mt10"><span>Ancre (optionnel)</span><input id="plan-anchor" placeholder="ex. en sortant du boulot"></label>
      <button class="btn primary block mt16" data-action="plan-create">Ajouter le plan</button>`);
  }

  function init() {
    document.getElementById('boot').style.display = 'none';
    // Délégation au niveau document : couvre #app, la tabbar, les sheets et l'overlay timer
    // (tous rendus hors de #app).
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.fin) foodInput(e); });
    document.addEventListener('error', e => {
      if (!e.target.matches?.('img.rep')) return;
      const fallback = document.createElement('span');
      fallback.className = 'illustration rep-error';
      fallback.textContent = 'Image indisponible';
      e.target.replaceWith(fallback);
    }, true);
    document.addEventListener('input', (e) => { const a = e.target.dataset && e.target.dataset.action; if (e.target.matches('input[data-f][data-b]') || a === 'cardio-dur' || a === 'lib-search' || a === 'move-search' || a === 'plate-target' || a === 'orm' || a === 'pick-search') onChange(e); });
    // Échap : ferme la feuille ouverte, sinon passe le repos (accessibilité clavier / desktop).
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        const root = document.querySelector('#sheet') || document.querySelector('#onboard');
        if (!root) return;
        const items = [...root.querySelectorAll('button, input, select, textarea, a[href], [tabindex]')]
          .filter(x => x.tabIndex >= 0 && !x.disabled && x.getClientRects().length);
        const first = items[0], last = items.at(-1);
        if (!first) return;
        if (!items.includes(document.activeElement) || document.activeElement === (e.shiftKey ? first : last)) {
          e.preventDefault(); (e.shiftKey ? last : first).focus();
        }
        return;
      }
      if (e.key !== 'Escape') return;
      if (document.getElementById('sheet')) closeSheet();
      else if (timer) compactTimer(true);
    });
    scheduleReminder();
    render();
    // illustrations du catalogue mises en cache pour le hors-ligne, après le premier rendu
    setTimeout(() => ILLU.warm(S().exercises.filter(e => !e.archived)), 2500);
    if (!S().settings.onboarded) startOnboarding();
    else checkSyncHash();
    window.addEventListener('hashchange', checkSyncHash);
  }

  window.UI = { init };
})();

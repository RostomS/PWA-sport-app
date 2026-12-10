/* Objectifs — logique pure (aucun DOM).
   Un objectif = { id, type, target, base?, exId?, metric?, muscle?, perWeek?, weeks?, deadline?, createdAt, achievedAt?, archived? }
   Types :
     lift   : charge (metric 'load') ou 1RM estimé (metric 'e1rm') sur un exercice — résultat
     weight : poids de corps cible — résultat
     waist  : tour de taille cible — résultat
     freq   : N séances/semaine, M semaines (pas forcément consécutives) — action
     volume : N séries/semaine sur un muscle, M semaines — action
   La progression des objectifs d'action se compte depuis la semaine de création :
   une semaine manquée ne remet rien à zéro (choix délibéré, cf. NEXT-PROMPT §3). */
(function () {
  const S = () => Store.State;
  const DAY = 864e5;
  const PROCESS = ['freq', 'volume'];
  const isProcess = (g) => PROCESS.includes(g.type);
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const r1 = (x) => Math.round(x * 10) / 10;

  // ---- mesures courantes ----
  function liftBest(exId, metric, since) {
    let best = null;
    for (const sess of S().sessions) {
      if (since && sess.date < since) continue;
      for (const e of sess.entries) {
        if (e.exId !== exId) continue;
        for (const s of e.sets) {
          if (!s.done || s.type === 'warm' || !(s.reps > 0) || !(s.weight > 0)) continue;
          const v = metric === 'load' ? s.weight : Logic.e1rm(s.weight, s.reps);
          if (best == null || v > best) best = v;
        }
      }
    }
    return best == null ? null : r1(best);
  }
  function lastBody(pick) {
    const w = (S().body || []).filter(e => pick(e) != null).sort((a, b) => a.date.localeCompare(b.date));
    return w.length ? pick(w[w.length - 1]) : null;
  }
  const curWeight = () => lastBody(e => e.weight);
  const curWaist = () => lastBody(e => e.measures && e.measures.taille);

  function current(g) {
    if (g.type === 'lift') return liftBest(g.exId, g.metric);
    if (g.type === 'weight') return curWeight();
    if (g.type === 'waist') return curWaist();
    return null;
  }

  // Semaines (lundi) depuis la création jusqu'à aujourd'hui, avec le compte de la semaine.
  function weeksSince(createdAt, countFn) {
    const out = [];
    const now = Logic.startOfWeek(new Date()).getTime();
    for (let t = Logic.startOfWeek(new Date(createdAt)).getTime(); t <= now; t += 7 * DAY) {
      const ref = new Date(t + 3 * DAY); // milieu de semaine : évite les décalages d'heure d'été
      out.push({ start: new Date(t), n: countFn(ref, Logic.startOfWeek(ref).getTime()), current: t === now });
    }
    return out;
  }
  const sessionsInWeek = (ref, wk) => S().sessions.filter(s => Logic.startOfWeek(new Date(s.date)).getTime() === wk).length;
  const setsInWeek = (muscle) => (ref) => (Logic.weeklyVolume(ref).find(r => r.muscle === muscle) || {}).sets || 0;

  // ---- progression ----
  // Renvoie { p (0..1), cur, remaining, unit, done, label, detail }
  function progress(g) {
    if (isProcess(g)) {
      const wk = weeksSince(g.createdAt, g.type === 'freq' ? sessionsInWeek : setsInWeek(g.muscle));
      const ok = wk.filter(w => w.n >= g.perWeek).length;
      const thisWeek = wk.length ? wk[wk.length - 1].n : 0;
      return { p: clamp01(ok / g.weeks), cur: ok, remaining: Math.max(0, g.weeks - ok), unit: 'sem.', weeks: wk, thisWeek,
        done: ok >= g.weeks };
    }
    const cur = current(g);
    const unit = g.type === 'waist' ? 'cm' : 'kg';
    if (cur == null) return { p: 0, cur: null, remaining: null, unit, done: false };
    let p, done;
    if (g.type === 'lift') {
      const span = g.target - (g.base || 0);
      p = span > 0 ? clamp01((cur - (g.base || 0)) / span) : (cur >= g.target ? 1 : 0);
      done = cur >= g.target;
    } else {
      // poids / taille : la direction est donnée par la cible vs la base ; tolérance ±0,5
      const dir = Math.sign(g.target - g.base) || -1;
      const span = Math.abs(g.target - g.base);
      done = dir < 0 ? cur <= g.target + 0.5 : cur >= g.target - 0.5;
      p = done ? 1 : span > 0 ? clamp01(((cur - g.base) * dir) / span) : 0;
    }
    return { p, cur, remaining: r1(g.target - cur), unit, done };
  }

  // ---- statut ----
  function status(g, pr) {
    if (g.archived) return 'archived';
    if (g.achievedAt) return 'achieved';
    if ((pr || progress(g)).done) return 'achieved';
    if (g.deadline && new Date(g.deadline).getTime() < Date.now() - DAY / 2) return 'overdue';
    return 'active';
  }

  // Marque les objectifs nouvellement atteints. Renvoie la liste (à célébrer une seule fois).
  async function sweep() {
    const fresh = [];
    for (const g of S().goals) {
      if (g.archived || g.achievedAt) continue;
      if (progress(g).done) { g.achievedAt = new Date().toISOString(); fresh.push(g); }
    }
    if (fresh.length) await Store.saveGoals();
    return fresh;
  }

  // Actifs triés : en retard d'abord (décision à prendre), puis les plus avancés.
  function active() {
    return S().goals.filter(g => !g.archived && !g.achievedAt)
      .map(g => ({ g, pr: progress(g) }))
      .sort((a, b) => (status(b.g, b.pr) === 'overdue') - (status(a.g, a.pr) === 'overdue') || b.pr.p - a.pr.p);
  }

  // ---- suggestions ----
  function suggest(type, opts = {}) {
    const st = S().settings;
    if (type === 'lift') {
      const exId = opts.exId; const metric = opts.metric || 'e1rm';
      const base = exId ? liftBest(exId, metric) : null;
      if (base == null) return { exId, metric, base: null, target: null };
      // +5 % arrondi à 2,5 kg (réaliste en 6–12 semaines pour un pratiquant non débutant)
      let target = Math.ceil(base * 1.05 / 2.5) * 2.5;
      if (target <= base) target += 2.5;
      return { exId, metric, base, target };
    }
    if (type === 'weight') {
      const base = curWeight(); const p = st.profile || {};
      let target = p.targetWeightKg;
      if (target == null && base != null) target = r1(base + (p.goal === 'masse' ? 3 : p.goal === 'seche' ? -4 : -2));
      return { base, target };
    }
    if (type === 'waist') {
      const base = curWaist();
      return { base, target: base == null ? null : r1(base + ((st.profile || {}).goal === 'masse' ? 0 : -3)) };
    }
    if (type === 'freq') {
      const done = Logic.regularityDays(4).filter(d => d.done).length / 4;
      const planned = st.mode || 4;
      return { perWeek: Math.max(2, Math.min(planned, Math.ceil(done) || 3)), weeks: 8 };
    }
    if (type === 'volume') return { muscle: opts.muscle || DATA.MUSCLE_GROUPS[0], perWeek: 12, weeks: 6 };
    return {};
  }

  function create(type, fields) {
    const g = Object.assign({ id: 'g' + Date.now().toString(36), type, createdAt: new Date().toISOString() }, fields);
    if (type === 'lift' && g.base == null) g.base = liftBest(g.exId, g.metric) || 0;
    if (type === 'weight' && g.base == null) g.base = curWeight();
    if (type === 'waist' && g.base == null) g.base = curWaist();
    return g;
  }

  window.Goals = { progress, status, sweep, active, suggest, create, current, liftBest, isProcess, curWeight, curWaist };
})();

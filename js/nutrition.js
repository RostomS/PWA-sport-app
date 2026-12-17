/* Énergie — logique pure (aucun DOM). Expose window.Energy.
   Sources (cf. NEXT-PROMPT §2) :
   - Mifflin-St Jeor : meilleure équation de repos en moyenne, mais erreur > 10 % pour ~1 personne sur 3
     → on affiche une fourchette ±10 % et on arrondit à 50 kcal (pas de fausse précision).
   - Facteur d'activité : maillon le plus faible (auto-déclaratif). Une seule source pour l'activité :
     soit le facteur, soit l'énergie active importée (Santé) — jamais les deux (double comptage).
   - Boucle adaptative : maintenance observée = apports moyens − pente du poids × 7 700 kcal/kg ÷ 7.
     Le 7 700 est lui-même approximatif (eau, glycogène en début de déficit).
   Journal : State.energy.days['AAAA-MM-JJ'] = { kcalIn, protein, activeKcal, steps, src } */
(function () {
  const S = () => Store.State;
  const KCAL_PER_KG = 7700;
  const r50 = (x) => Math.round(x / 50) * 50;
  const FACTORS = [
    [1.2, 'Sédentaire', 'Travail assis, peu de marche, pas de sport.'],
    [1.375, 'Léger', '1 à 3 séances par semaine, ou métier un peu actif.'],
    [1.55, 'Modéré', '3 à 5 séances par semaine.'],
    [1.725, 'Actif', '6 à 7 séances par semaine, ou métier physique.'],
    [1.9, 'Très actif', 'Entraînement biquotidien ou métier très physique.'],
  ];

  const key = (d) => { const x = d ? new Date(d) : new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  function offsetDay(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return key(d);
  }
  const days = () => (S().energy = S().energy || { days: {} }).days;
  const day = (k) => days()[k || key()] || {};
  // source : 'factor' (facteur déclaratif) | 'tracked' (énergie active importée de Santé) | 'detail' (pas + séances estimés)
  // met : intensité des séances (Compendium 2024) ; rate : rythme de sèche en % du poids par semaine.
  const settings = () => Object.assign({ activity: 1.55, source: 'detail', met: 5, rate: 0.75 }, S().settings.energy || {});

  // ---- dépense d'activité estimée (v25) ----
  // Séances : 2024 Adult Compendium — 02054 musculation multi-exercices 8–15 reps = 3,5 MET ; 02052 squats/soulevés
  // avec effort = 5,0 MET ; 02050 bodybuilding vigoureux = 6,0 MET. On compte la part NETTE (MET − 1) : le repos
  // est déjà dans le métabolisme de base, sinon il serait compté deux fois. Le 1 MET « standard » surestime le
  // repos d'environ 20 % chez beaucoup de gens : erreur de second ordre, déclarée.
  const METS = [
    [3.5, 'Modérée', 'Circuit 8–15 reps, charges légères, longues pauses.'],
    [5, 'Soutenue', 'Polyarticulaires lourds, séries proches de l’échec.'],
    [6, 'Intense', 'Peu de repos, supersets, rythme élevé.'],
  ];
  const CARDIO_MET = 6; // vélo / rameur / tapis à allure modérée (ordre de grandeur Compendium)
  // Pas : longueur de pas ≈ 0,415 × taille (H) / 0,413 (F) — règle d'usage, corrélation modeste avec la réalité
  // (r ≈ 0,46 dans une validation). Coût net de la marche ≈ 0,55 kcal/kg/km : coût brut mesuré ~0,75 kcal/kg/km
  // sur terrain plat, moins ~0,2 kcal/kg/km de repos (12 min/km à 5 km/h × 1 kcal/kg/h).
  const WALK_NET = 0.55;
  function stepsKcal(steps, kg) {
    if (!(steps > 0) || !(kg > 0)) return null;
    const p = S().settings.profile || {}; const h = +p.heightCm || 175;
    const km = steps * h / 100 * (p.sex === 'f' ? 0.413 : 0.415) / 1000;
    return { steps, km, kcal: Math.round(WALK_NET * kg * km), assumedHeight: !p.heightCm };
  }
  function sessionNet(s, kg, met) {
    if (!(s.durationMin > 0) || !(kg > 0)) return 0;
    const m = met || settings().met;
    const cMin = s.cardio && s.cardio.duration > 0 && s.cardio.duration < s.durationMin ? +s.cardio.duration : 0;
    return Math.round((m - 1) * kg * (s.durationMin - cMin) / 60 + (CARDIO_MET - 1) * kg * cMin / 60);
  }
  function sessionsOn(k) { return (S().sessions || []).filter(s => key(s.date) === k); }
  // Activité estimée d'un jour : pas + séances (nettes), ou énergie active importée.
  function dayActivity(k, kg) {
    const d = day(k); kg = kg || lastWeight();
    const st = stepsKcal(d.steps, kg);
    const ses = sessionsOn(k).map(s => ({ name: s.name, min: s.durationMin || 0, cardio: s.cardio && s.cardio.duration ? s.cardio.duration : 0, kcal: sessionNet(s, kg) }));
    const sesK = ses.reduce((a, x) => a + x.kcal, 0);
    return { steps: st, sessions: ses, stepsKcal: st ? st.kcal : 0, sessKcal: sesK, est: (st ? st.kcal : 0) + sesK, health: d.activeKcal > 0 ? d.activeKcal : null };
  }
  // Moyenne d'activité estimée sur 7 jours (hors aujourd'hui) : ≥ 3 jours de pas exigés.
  function detailAvg() {
    const kg = lastWeight(); const ks = []; for (let i = 1; i <= 7; i++) ks.push(offsetDay(-i));
    const withSteps = ks.filter(k => day(k).steps > 0);
    if (withSteps.length < 3 || !kg) return null;
    const stepAvg = withSteps.reduce((a, k) => a + stepsKcal(day(k).steps, kg).kcal, 0) / withSteps.length;
    const sesAvg = ks.reduce((a, k) => a + dayActivity(k, kg).sessKcal, 0) / 7;
    return { value: stepAvg + sesAvg, steps: stepAvg, sessions: sesAvg, n: withSteps.length };
  }

  function lastWeight() {
    const w = (S().body || []).filter(e => e.weight != null).sort((a, b) => a.date.localeCompare(b.date));
    return w.length ? +w[w.length - 1].weight : null;
  }

  // ---- métabolisme de repos ----
  function bmr() {
    const p = S().settings.profile || {}; const kg = lastWeight();
    const missing = [];
    if (kg == null) missing.push('poids');
    if (!p.heightCm) missing.push('taille');
    if (!p.birthYear) missing.push('année de naissance');
    if (!p.sex) missing.push('sexe');
    if (missing.length) return { missing };
    const age = new Date().getFullYear() - p.birthYear;
    const value = 10 * kg + 6.25 * p.heightCm - 5 * age + (p.sex === 'f' ? -161 : 5);
    const out = { value, kg, age, method: 'Mifflin-St Jeor', missing: [] };
    if (p.bodyFatPct > 0 && p.bodyFatPct < 60) out.katch = 370 + 21.6 * kg * (1 - p.bodyFatPct / 100);
    return out;
  }

  // Énergie active importée : moyenne des 7 derniers jours renseignés (≥ 3 jours exigés).
  function activeAvg() {
    const ks = Object.keys(days()).sort().reverse().filter(k => days()[k].activeKcal > 0);
    const recent = ks.filter(k => k <= key() && k >= offsetDay(-6));
    if (recent.length < 3) return null;
    return { value: recent.reduce((a, k) => a + days()[k].activeKcal, 0) / recent.length, n: recent.length };
  }

  // ---- dépense totale (formule) ----
  function tdee() {
    const b = bmr(); if (b.missing.length) return { missing: b.missing };
    const st = settings();
    let value, how;
    const act = st.source === 'tracked' ? activeAvg() : null;
    const det = st.source === 'detail' ? detailAvg() : null;
    if (act) { value = b.value * 1.1 + act.value; how = `repos × 1,1 (digestion) + énergie active importée (moy. ${act.n} j)`; }
    else if (det) { value = b.value * 1.1 + det.value; how = `repos × 1,1 (digestion) + pas et séances estimés (moy. 7 j, ${det.n} j de pas)`; }
    else {
      value = b.value * st.activity;
      const f = FACTORS.find(x => x[0] === +st.activity);
      how = `repos × ${String(st.activity).replace('.', ',')} (${f ? f[1].toLowerCase() : 'facteur'})`;
      if (st.source === 'tracked') how += ' — pas assez de jours importés, repli sur le facteur';
      if (st.source === 'detail') how += ' — moins de 3 jours de pas sur 7, repli sur le facteur';
    }
    return { value, low: r50(value * 0.9), high: r50(value * 1.1), how, bmr: b, missing: [] };
  }

  // ---- maintenance observée (boucle adaptative) ----
  const ADAPT_MIN_DAYS = 14;
  // Un jour du journal détaillé avec une seule prise notée est probablement incomplet : il tirerait la moyenne des
  // apports vers le bas, donc la maintenance observée aussi. On ne garde que les jours « complets » (≥ 2 repas notés).
  // Les totaux saisis ou importés (Santé, manuel) sont pris tels quels.
  function complete(k) {
    const d = days()[k]; if (!(d && d.kcalIn > 0)) return false;
    const meals = S().food?.days[k] || [];
    // Les anciens jours mixtes sans provenance fiable restent conservés mais exclus.
    if (!d.intakeSource && meals.length && d.src !== 'journal') return false;
    if ((d.intakeSource || d.src) !== 'journal') return true;
    return new Set(meals.map(e => e.meal)).size >= 2;
  }
  function observed() {
    const from = offsetDay(-28), today = key();
    const available = Object.keys(days()).filter(k => k >= from && k < today && complete(k)).sort();
    const weights = (S().body || []).filter(e => e.weight > 0 && key(e.date) >= from && key(e.date) <= today)
      .sort((a, b) => a.date.localeCompare(b.date));
    const last = weights.length ? key(weights.at(-1).date) : null;
    // Une pesée par jour. Ne pas extrapoler une pente ancienne aux repas récents.
    const distinct = new Map(weights.map(e => [key(e.date), e]));
    const shared = available.length ? [...distinct].filter(([k]) => k >= available[0]) : [];
    const ks = shared.length ? available.filter(k => k >= shared[0][0] && k <= last) : [];
    const sl = last >= offsetDay(-7) ? Logic.weightSlope(28, shared.map(([,e]) => e)) : null;
    const out = { n: ks.length, logged: available.length, last, need: ADAPT_MIN_DAYS, slope: sl };
    if (ks.length < ADAPT_MIN_DAYS || !sl) return out;
    const avgIn = ks.reduce((a, k) => a + days()[k].kcalIn, 0) / ks.length;
    const value = avgIn - sl.perWeek * KCAL_PER_KG / 7;
    if (value > 0) { out.avgIn = avgIn; out.value = value; }
    return out;
  }

  // ---- poids tendance (v26) ----
  // Moyenne mobile exponentielle quotidienne (α = 0,1, à la « Hacker's Diet ») : un jour sans pesée garde la tendance
  // de la veille (imputation). Lisse l'eau et le glycogène (±1–2 kg d'un jour à l'autre). Contrepartie déclarée :
  // la tendance a ~1 semaine de retard sur un vrai changement. La maintenance observée garde la régression linéaire
  // sur 28 jours (autre lissage, sans retard mais sensible aux pesées extrêmes en bord de fenêtre).
  const ALPHA = 0.1;
  function trend(n) {
    n = n || 56;
    const ws = (S().body || []).filter(e => e.weight != null).sort((a, b) => a.date.localeCompare(b.date));
    if (!ws.length || key(ws[0].date) > key()) return null;
    const byDay = {}; ws.forEach(e => { byDay[key(e.date)] = +e.weight; });
    const first = new Date(key(ws[0].date) + 'T12:00').getTime(); const today = new Date(key() + 'T12:00').getTime();
    const series = []; let t = null;
    for (let d = new Date(first); d.getTime() <= today; d.setDate(d.getDate() + 1)) {
      const k = key(d); const w = byDay[k];
      if (w != null) t = t == null ? w : t + ALPHA * (w - t);
      series.push({ k, raw: w != null ? w : null, trend: t });
    }
    const last = series[series.length - 1];
    const ago = series.length > 14 ? series[series.length - 15] : null;
    return { series: series.slice(-n), cur: last.trend, perWeek: ago && key(ws.at(-1).date) >= offsetDay(-7) ? (last.trend - ago.trend) / 2 : null, n: ws.length };
  }

  // ---- cible ----
  function target() {
    const t = tdee(); if (t.missing.length) return { missing: t.missing };
    const ob = observed();
    const lock = settings().locked;
    const goalNow = S().settings.profile?.goal || 'maintien';
    const lockApplies = lock?.kcal > 0 && lock.goal === goalNow && (lock.rate == null || lock.rate === +settings().rate);
    if (ob.value != null && weekendGap() && ob.value < t.value && !lockApplies) {
      ob.held = true; delete ob.value;
    }
    const base = ob.value != null ? ob.value : t.value;
    const kg = t.bmr.kg; const goal = (S().settings.profile || {}).goal;
    let kcal, lo, hi, rule;
    const st0 = settings();
    const onBreak = goal === 'seche' && st0.breakUntil && st0.breakUntil >= key();
    if (onBreak) {
      // Pause de régime (MATADOR : 2 semaines à l'équilibre entre blocs de déficit). Outil d'adhérence ; l'effet
      // « métabolique » n'est démontré que chez des hommes obèses (n = 51). Chez des pratiquants entraînés (ICECAP,
      // Peos 2021) : ni plus de gras perdu ni plus de masse maigre gardée, mais moins de faim. v28 : texte aligné.
      kcal = base; lo = base * 0.95; hi = base * 1.05;
      rule = `Pause de régime jusqu’au ${new Date(st0.breakUntil + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} : maintenance, puis reprise du déficit. Elle aide surtout à tenir (moins de faim) ; elle n’accélère pas la perte de gras.`;
    } else if (goal === 'seche') {
      // 0,5 à 1 % du poids / semaine ; déficit plafonné à 25 % de la maintenance
      const d = (pct) => Math.min(base * 0.25, kg * pct * KCAL_PER_KG / 7);
      const rate = Math.min(1, Math.max(0.25, +settings().rate || 0.75)) / 100;
      kcal = base - d(rate); lo = base - d(Math.min(0.01, rate + 0.0025)); hi = base - d(Math.max(0.0025, rate - 0.0025));
      const dk = Math.round(d(rate));
      rule = `Déficit visant −${String(rate * 100).replace('.', ',')} % du poids par semaine (repère : 0,5 à 1 % ; au-delà, la perte de muscle augmente). Déficit plafonné à 25 % de la maintenance.${dk > 500 ? ` Ici ≈ ${dk} kcal/j : autour de 500 kcal/j, les gains moyens de masse maigre peuvent diminuer (Murphy & Koehler 2022). Ce repère varie selon les personnes.` : ''}`;
    } else if (goal === 'masse') {
      kcal = base * 1.075; lo = base * 1.05; hi = base * 1.10;
      rule = 'Surplus de +5 à +10 % : heuristique courante, pas de chiffre validé par les études.';
    } else if (goal === 'recomp') {
      kcal = base * 0.95; lo = base * 0.9; hi = base;
      rule = 'Maintenance à −10 % : heuristique de recomposition, la marge d’erreur domine ici.';
    } else {
      kcal = base; lo = base * 0.95; hi = base * 1.05;
      rule = 'Aucun objectif défini : cible = maintenance.';
    }
    // fourchette élargie de l'erreur de formule tant que la boucle n'a pas de données
    if (ob.value == null) { lo *= 0.9; hi *= 1.1; }
    // plancher : jamais sous le métabolisme de repos estimé
    let floored = false;
    if (kcal < t.bmr.value) { kcal = t.bmr.value; floored = true; }
    lo = Math.max(lo, t.bmr.value * 0.95);
    const pLo = goal === 'seche' ? 1.8 : 1.6, pHi = 2.2;
    // Cible verrouillée par le bilan hebdomadaire : elle ne bouge qu'une fois par semaine, sur validation, et par pas
    // de 150 kcal au plus (évite d'osciller avec un journal irrégulier). Changer d'objectif ou de rythme la libère.
    const fresh = r50(kcal);
    const lk = st0.locked;
    let locked = false;
    if (!onBreak && lockApplies) {
      const shift = lk.kcal - kcal; kcal = lk.kcal; lo += shift; hi += shift; locked = true;
    }
    return { kcal: r50(kcal), fresh, locked, onBreak: !!onBreak, low: r50(lo), high: r50(hi), base: r50(base), baseKind: ob.value != null ? 'observed' : 'formula',
      formula: r50(t.value), formulaRange: [t.low, t.high], observed: ob, how: t.how, rule, bmr: t.bmr, goal: goal || 'maintien', deficit: Math.round(base - kcal), floored,
      protein: { lo: Math.round(kg * pLo), hi: Math.round(kg * pHi), target: Math.round(kg * (pLo + pHi) / 2) }, missing: [] };
  }

  // ---- bilan hebdomadaire (v26) ----
  // Dû 7 jours après le précédent, seulement si le journal le permet (≥ 5 jours d'apports sur 7) ou si une cible est
  // déjà verrouillée. Propose la cible recalculée, bornée à ±150 kcal de la cible en cours.
  const STEP_MAX = 150;
  function intakeDays(n) { let c = 0; for (let i = 1; i <= n; i++) if (complete(offsetDay(-i))) c++; return c; }
  // Week-end non noté alors que la semaine l'est : on mange souvent plus le week-end, donc la moyenne serait
  // sous-estimée et le bilan proposerait une baisse injustifiée. Regarde les 14 derniers jours.
  function weekendGap() {
    let wk = 0, wkLogged = 0, we = 0, weLogged = 0;
    for (let i = 1; i <= 14; i++) { const k = offsetDay(-i); const dow = new Date(k + 'T12:00').getDay(); const isWe = dow === 0 || dow === 6;
      if (isWe) { we++; if (complete(k)) weLogged++; } else { wk++; if (complete(k)) wkLogged++; } }
    return wkLogged / wk >= 0.6 && weLogged / we < 0.5;
  }
  function checkin() {
    const t = target(); if (t.missing && t.missing.length) return null;
    const st = settings(); const last = st.lastCheckin;
    const since = last ? Math.round((new Date(key() + 'T12:00') - new Date(last + 'T12:00')) / 864e5) : null;
    const logged = intakeDays(7);
    const due = !t.onBreak && (since == null || since >= 7) && (t.locked || logged >= 5);
    const cur = t.kcal; let delta = Math.max(-STEP_MAX, Math.min(STEP_MAX, t.fresh - cur));
    const gap = weekendGap();
    const held = gap && delta < 0;
    const insufficient = t.locked && t.observed.value == null && st.locked.observed !== false;
    if (held || insufficient) delta = 0; // pas de baisse sur des données qui oublient le week-end
    let proposal = r50(cur + delta); if (proposal < t.bmr.value) proposal = r50(t.bmr.value + 25);
    const tr = trend(); const kg = t.bmr.kg;
    const goalRate = t.goal === 'seche' ? -kg * (+st.rate || 0.75) / 100 : t.goal === 'masse' ? kg * 0.0025 : 0;
    return { due, since, logged, coverage: t.observed.n, last: t.observed.last, cur, fresh: t.fresh, proposal, delta: proposal - cur, capped: !held && !insufficient && Math.abs(t.fresh - cur) > STEP_MAX, weekendGap: gap, held, insufficient,
      trendRate: tr && tr.perWeek != null ? tr.perWeek : null, goalRate, baseKind: t.baseKind, base: t.base };
  }
  async function acceptCheckin(kcal) {
    const t = target(); const st = settings();
    S().settings.energy = Object.assign(st, { locked: { kcal, observed: t.baseKind === 'observed' || (t.locked && st.locked.observed !== false), goal: t.goal, rate: t.goal === 'seche' ? +st.rate : null, at: key() }, lastCheckin: key() });
    await Store.saveSettings();
  }
  async function startBreak(daysN) {
    S().settings.energy = Object.assign(settings(), { breakUntil: offsetDay((daysN || 14) - 1) }); await Store.saveSettings();
  }
  async function endBreak() { const st = settings(); delete st.breakUntil; S().settings.energy = st; await Store.saveSettings(); }

  // ---- dépense d'un jour donné, décomposée (onglet Nutrition) ----
  // Digestion (effet thermique) ≈ 10 % de l'apport (5–15 % selon la composition : protéines 20–30 %, glucides
  // 5–10 %, lipides 0–3 %). Sans apport saisi, 10 % du repos.
  function dayBurn(k, intake) {
    const b = bmr(); if (b.missing.length) return { missing: b.missing };
    const st = settings(); const a = dayActivity(k, b.kg);
    const tef = Math.round(0.1 * (intake > 0 ? intake : b.value));
    let parts, how;
    if (st.source === 'factor') {
      const rest = b.value * st.activity - b.value;
      parts = [['bmr', 'Métabolisme de repos', b.value], ['fac', `Activité + digestion (×${String(st.activity).replace('.', ',')})`, rest]];
      how = 'factor';
    } else if (st.source === 'tracked' && (a.health != null || activeAvg())) {
      const act = a.health != null ? a.health : activeAvg().value;
      parts = [['bmr', 'Métabolisme de repos', b.value], ['tef', 'Digestion', tef], ['act', a.health != null ? 'Énergie active (Santé)' : 'Énergie active (moy. 7 j)', act]];
      how = 'sante';
    } else {
      parts = [['bmr', 'Métabolisme de repos', b.value], ['tef', 'Digestion', tef], ['steps', 'Pas', a.stepsKcal], ['sess', 'Séances', a.sessKcal]];
      how = 'detail';
    }
    const total = parts.reduce((x, p) => x + p[2], 0);
    return { parts, total, low: total * 0.9, high: total * 1.1, how, act: a, bmr: b, missing: [] };
  }

  // ---- projection : modèle dynamique simplifié ----
  // La règle « 7 700 kcal = 1 kg » appliquée à une date future surestime la perte, car la dépense baisse avec le
  // poids (Hall 2008, 2011). Ici : la maintenance baisse de ~22 kcal/j par kg perdu (ordre de grandeur de la règle
  // de Hall : ~24 kcal/j pour 1 kg d'écart à l'équilibre, adulte en surpoids). Simplification déclarée : la
  // composition de la perte (gras / maigre / eau) n'est pas modélisée.
  const ADAPT = 22;
  function project(kg0, intake, maint, goalKg) {
    if (!(kg0 > 0) || !(intake > 0) || !(maint > 0)) return null;
    const plateau = kg0 + (intake - maint) / ADAPT; let w = kg0; const pts = [];
    let reach = null;
    for (let dd = 1; dd <= 730; dd++) {
      w += (intake - (maint + ADAPT * (w - kg0))) / KCAL_PER_KG;
      if (dd % 7 === 0) pts.push(w);
      if (reach == null && goalKg && ((goalKg < kg0 && w <= goalKg) || (goalKg > kg0 && w >= goalKg))) reach = dd;
    }
    const naive = goalKg ? Math.abs(goalKg - kg0) * KCAL_PER_KG / Math.max(1, Math.abs(maint - intake)) : null;
    return { plateau, reach, naive: naive != null && isFinite(naive) ? Math.round(naive) : null, w12: pts[11], pts };
  }

  // Dépense brute d'une séance (MET × kg × h). 5 MET : musculation polyarticulaire (Compendium 2024).
  // Informatif seulement : déjà comprise dans le facteur d'activité.
  function sessionKcal(durationMin, kg, met) {
    if (!(durationMin > 0) || !(kg > 0)) return null;
    return Math.round((met || 5) * kg * durationMin / 60);
  }

  // ---- entrée unique : saisie manuelle, Raccourci iOS, lien #sync, plus tard natif ----
  let pending = Promise.resolve();
  function ingest(o) {
    const result = pending.then(() => applyIntake(o));
    pending = result.catch(() => {});
    return result;
  }
  async function applyIntake(o) {
    const k = o.date ? key(o.date + (o.date.length === 10 ? 'T12:00' : '')) : key();
    const d = Object.assign({}, days()[k] || {});
    const add = o.mode === 'add';
    for (const f of ['kcalIn', 'protein']) if (o[f] != null && !isNaN(o[f])) d[f] = Math.max(0, Math.round((add ? (d[f] || 0) : 0) + +o[f]));
    for (const f of ['activeKcal', 'steps']) if (o[f] != null && !isNaN(o[f])) d[f] = Math.round(+o[f]); // valeurs journalières : remplacées
    // La provenance de l'apport ne doit jamais changer lors d'une saisie de pas.
    const source = o.source || 'manuel';
    if (o.kcalIn != null) d.src = d.intakeSource = source;
    if (o.protein != null) d.proteinSource = source;
    for (const f of ['steps', 'activeKcal']) if (o[f] != null) d[f + 'Source'] = source;
    const energy = { ...S().energy, days: { ...days(), [k]: d } };
    let entry;
    if (o.weightKg > 20 && o.weightKg < 300) {
      const previous = S().body.find(b => b.src === source && key(b.date) === k);
      entry = { id: previous?.id ?? Date.now(), date: new Date(k + 'T08:00').toISOString(),
        weight: +(+o.weightKg).toFixed(1), measures: previous?.measures || {}, src: source };
    }
    await Store.saveIntake(energy, entry);
    S().energy = energy;
    if (entry) {
      S().body = S().body.filter(b => b.id !== entry.id);
      S().body.push(entry);
      S().body.sort((a,b) => a.date.localeCompare(b.date));
    }
    return k;
  }

  // Lit « ?kcal=512&steps=8400&kg=78.2&date=2026-12-08 », une URL complète, ou « chrono-sync?… ».
  function parseSync(str) {
    if (!str) return null;
    const q = String(str).trim().split('?').slice(1).join('?') || String(str).trim();
    const p = new URLSearchParams(q.replace(/^#/, ''));
    // iOS en français peut écrire « 8 400 » (espace fine), « 78,2 » ou « 512 kcal » : on retire espaces et unités.
    const n = (x) => { const m = String(p.get(x) || '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : null; };
    const o = { activeKcal: n('kcal') ?? n('active'), steps: n('steps'), weightKg: n('kg'), kcalIn: n('in'), protein: n('prot') };
    const date = p.get('date'); if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) o.date = date;
    // bornes : on écarte ce qui n'est pas plausible au lieu de polluer le journal
    if (o.activeKcal != null && (o.activeKcal < 0 || o.activeKcal > 8000)) o.activeKcal = null;
    if (o.steps != null && (o.steps < 0 || o.steps > 150000)) o.steps = null;
    if (o.weightKg != null && (o.weightKg < 25 || o.weightKg > 300)) o.weightKg = null;
    if (o.kcalIn != null && (o.kcalIn < 0 || o.kcalIn > 15000)) o.kcalIn = null;
    if (o.protein != null && (o.protein < 0 || o.protein > 600)) o.protein = null;
    if (['activeKcal', 'steps', 'weightKg', 'kcalIn', 'protein'].every(f => o[f] == null)) return null;
    return o;
  }

  window.Energy = { FACTORS, METS, key, day, days, settings, bmr, tdee, observed, target, sessionKcal, ingest, parseSync, activeAvg, ADAPT_MIN_DAYS, r50,
    stepsKcal, sessionNet, dayActivity, detailAvg, dayBurn, project, lastWeight, KCAL_PER_KG,
    trend, checkin, acceptCheckin, startBreak, endBreak, intakeDays, complete, weekendGap };
})();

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
  const days = () => (S().energy = S().energy || { days: {} }).days;
  const day = (k) => days()[k || key()] || {};
  const settings = () => Object.assign({ activity: 1.55, source: 'factor' }, S().settings.energy || {});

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
    const recent = ks.filter(k => (Date.now() - new Date(k + 'T12:00').getTime()) / 864e5 <= 8).slice(0, 7);
    if (recent.length < 3) return null;
    return { value: recent.reduce((a, k) => a + days()[k].activeKcal, 0) / recent.length, n: recent.length };
  }

  // ---- dépense totale (formule) ----
  function tdee() {
    const b = bmr(); if (b.missing.length) return { missing: b.missing };
    const st = settings();
    let value, how;
    const act = st.source === 'tracked' ? activeAvg() : null;
    if (act) { value = b.value * 1.1 + act.value; how = `repos × 1,1 (digestion) + énergie active importée (moy. ${act.n} j)`; }
    else {
      value = b.value * st.activity;
      const f = FACTORS.find(x => x[0] === +st.activity);
      how = `repos × ${String(st.activity).replace('.', ',')} (${f ? f[1].toLowerCase() : 'facteur'})`;
      if (st.source === 'tracked') how += ' — pas assez de jours importés, repli sur le facteur';
    }
    return { value, low: r50(value * 0.9), high: r50(value * 1.1), how, bmr: b, missing: [] };
  }

  // ---- maintenance observée (boucle adaptative) ----
  const ADAPT_MIN_DAYS = 14;
  function observed() {
    const from = Date.now() - 28 * 864e5;
    const ks = Object.keys(days()).filter(k => days()[k].kcalIn > 0 && new Date(k + 'T12:00').getTime() >= from && k < key());
    const sl = Logic.weightSlope(28);
    const out = { n: ks.length, need: ADAPT_MIN_DAYS, slope: sl };
    if (ks.length < ADAPT_MIN_DAYS || !sl) return out;
    const avgIn = ks.reduce((a, k) => a + days()[k].kcalIn, 0) / ks.length;
    out.avgIn = avgIn; out.value = avgIn - sl.perWeek * KCAL_PER_KG / 7;
    return out;
  }

  // ---- cible ----
  function target() {
    const t = tdee(); if (t.missing.length) return { missing: t.missing };
    const ob = observed();
    const base = ob.value != null ? ob.value : t.value;
    const kg = t.bmr.kg; const goal = (S().settings.profile || {}).goal;
    let kcal, lo, hi, rule;
    if (goal === 'seche') {
      // 0,5 à 1 % du poids / semaine ; déficit plafonné à 25 % de la maintenance
      const d = (pct) => Math.min(base * 0.25, kg * pct * KCAL_PER_KG / 7);
      kcal = base - d(0.0075); lo = base - d(0.01); hi = base - d(0.005);
      rule = 'Déficit visant −0,5 à −1 % du poids par semaine (au-delà, la perte de muscle augmente).';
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
    const pLo = goal === 'seche' ? 1.8 : 1.6, pHi = 2.2;
    return { kcal: r50(kcal), low: r50(lo), high: r50(hi), base: r50(base), baseKind: ob.value != null ? 'observed' : 'formula',
      formula: r50(t.value), formulaRange: [t.low, t.high], observed: ob, how: t.how, rule, bmr: t.bmr,
      protein: { lo: Math.round(kg * pLo), hi: Math.round(kg * pHi), target: Math.round(kg * (pLo + pHi) / 2) }, missing: [] };
  }

  // Dépense brute d'une séance (MET × kg × h). 5 MET : musculation polyarticulaire (Compendium 2024).
  // Informatif seulement : déjà comprise dans le facteur d'activité.
  function sessionKcal(durationMin, kg, met) {
    if (!(durationMin > 0) || !(kg > 0)) return null;
    return Math.round((met || 5) * kg * durationMin / 60);
  }

  // ---- entrée unique : saisie manuelle, Raccourci iOS, lien #sync, plus tard natif ----
  async function ingest(o) {
    const k = o.date ? key(o.date + (o.date.length === 10 ? 'T12:00' : '')) : key();
    const d = Object.assign({}, days()[k] || {});
    const add = o.mode === 'add';
    for (const f of ['kcalIn', 'protein']) if (o[f] != null && !isNaN(o[f])) d[f] = Math.max(0, Math.round((add ? (d[f] || 0) : 0) + +o[f]));
    for (const f of ['activeKcal', 'steps']) if (o[f] != null && !isNaN(o[f])) d[f] = Math.round(+o[f]); // valeurs journalières : remplacées
    if (o.source) d.src = o.source;
    days()[k] = d;
    await Store.saveEnergy();
    if (o.weightKg > 20 && o.weightKg < 300) {
      const e = { id: Date.now(), date: new Date(k + 'T08:00').toISOString(), weight: +(+o.weightKg).toFixed(1), measures: {}, src: o.source };
      // une pesée importée remplace celle du même jour venant de la même source
      S().body = (S().body || []).filter(b => !(b.src && b.src === o.source && b.date.slice(0, 10) === e.date.slice(0, 10)));
      await Store.saveBody(e); S().body.push(e);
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

  window.Energy = { FACTORS, key, day, days, settings, bmr, tdee, observed, target, sessionKcal, ingest, parseSync, activeAvg, ADAPT_MIN_DAYS, r50 };
})();

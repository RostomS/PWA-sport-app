/* logic.js — Toute la logique d’entraînement (pas de rendu ici).
   Double progression, stagnation, deload, volume hebdo, recompo au temps dispo,
   substitution, records, arrondi aux incréments disponibles. */
(function () {
  const S = () => Store.State;

  // ---------- utilitaires ----------
  const e1rm = (w, r) => (w || 0) * (1 + (r || 0) / 30);
  function round(v, step) { return Math.round(v / step) * step; }
  function roundToIncrement(weight, equipment) {
    const step = (S().settings.increments[equipment]) || 1;
    return +(round(weight, step)).toFixed(2);
  }
  function startOfWeek(d) {
    const x = new Date(d); const day = (x.getDay() + 6) % 7; // lundi=0
    x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - day); return x;
  }

  // ---------- occurrences historiques ----------
  function occurrences(exId) {
    const out = [];
    for (const sess of S().sessions) {
      const entries = sess.entries.filter(en => en.exId === exId && doneSets(en).length);
      if (entries.length) out.push({ date: sess.date, entry: {
        ...entries[0], sets: entries.flatMap(en => doneSets(en))
      } });
    }
    return out; // ordre chrono croissant
  }
  const lastOccurrence = (exId) => { const o = occurrences(exId); return o.length ? o[o.length - 1] : null; };

  // Séries "de travail" : validées, avec reps, et NON d'échauffement (l'échauffement
  // ne compte ni dans le volume, ni dans la progression, ni dans les records).
  function doneSets(entry) { return entry.sets.filter(s => s.done && (s.reps || 0) > 0 && s.type !== 'warm'); }

  // ---------- 4. Moteur de double progression ----------
  function progression(exId) {
    const ex = S().ex(exId); if (!ex) return null;
    const last = lastOccurrence(exId); if (!last) return null;
    const sets = doneSets(last.entry); if (!sets.length) return null;
    const topWeight = Math.max(...sets.map(s => s.weight || 0));
    const workingSets = sets.filter(s => (s.weight || 0) === topWeight);
    const allAtTop = workingSets.length >= sets.length && workingSets.every(s => (s.reps || 0) >= ex.repMax);
    if (allAtTop) {
      const suggested = roundToIncrement(topWeight + (S().settings.increments[ex.equipment] || 1), ex.equipment);
      return { type: 'load', from: topWeight, to: suggested, unit: 'kg',
        label: `Monte à ${suggested} kg — toutes les séries au sommet de la fourchette (${ex.repMax} reps).` };
    }
    const targetReps = Math.min(ex.repMax, (Math.min(...workingSets.map(s => s.reps || 0)) || ex.repMin) + 1);
    return { type: 'reps', weight: topWeight, to: targetReps,
      label: `Garde ${topWeight} kg, vise ${targetReps} reps (une de plus que la dernière fois).` };
  }

  // ---------- 5. Stagnation + ordre des leviers ----------
  function stagnation(exId) {
    const ex = S().ex(exId); if (!ex) return null;
    const occ = occurrences(exId).filter(o => new Date(o.date).getTime() >= Date.now() - 42 * 864e5).slice(-3);
    if (occ.length < 2) return null;
    const scores = occ.map(o => Math.max(...doneSets(o.entry).map(s => e1rm(s.weight, s.reps)), 0));
    const noProgress = scores.every((v, i) => i === 0 || v <= scores[0] + 0.01);
    if (!noProgress) return null;
    const sessionsStuck = occ.length;
    // Ordre imposé : d’abord baisser le RIR (surtout isolations), puis seulement ajouter une série.
    // v28 : si les séries sont déjà à ≤ 1 RIR, se rapprocher encore de l'échec n'apporte presque rien en croissance
    // (Refalo 2024 : 1–2 RIR ≈ échec) et coûte de la fatigue → on passe directement au levier volume.
    const rirs = doneSets(occ[occ.length - 1].entry).map(s => s.rir).filter(r => r != null && r !== '');
    if (!rirs.length) return { level: 'info', label: 'Meilleur score inchangé. Note tes répétitions en réserve (RIR) avant de modifier le volume.' };
    const nearFail = rirs.length && rirs.reduce((a, r) => a + +r, 0) / rirs.length <= 1;
    if (!nearFail && (sessionsStuck < 3 || ex.role === 'isolation')) {
      return { level: 'rir', label: 'Stagnation : rapproche-toi de l’échec — vise 1 RIR de moins avant d’ajouter du volume.' };
    }
    return { level: 'set', label: nearFail ? 'Effort déjà élevé. Si tu récupères bien, tu peux essayer une série supplémentaire.' : 'Meilleur score inchangé. Vérifie ton effort et ta récupération avant d’ajouter une série.' };
  }

  // ---------- 21. Records personnels ----------
  function prForEntry(exId, sets, beforeDate) {
    let maxW = 0, maxVol = 0, previous = false;
    for (const sess of S().sessions) {
      if (beforeDate && sess.date >= beforeDate) continue;
      for (const e of sess.entries.filter(e => e.exId === exId)) {
        for (const st of doneSets(e)) {
          previous = true;
          maxW = Math.max(maxW, st.weight || 0);
          maxVol = Math.max(maxVol, (st.weight || 0) * st.reps);
        }
      }
    }
    if (!previous) return [];
    const work = sets.filter(s => s.done && s.type !== 'warm');
    const curW = Math.max(...work.map(s => s.weight || 0), 0);
    const curVol = Math.max(...work.map(s => (s.weight || 0) * (s.reps || 0)), 0);
    const badges = [];
    if (curW > maxW && curW > 0) badges.push({ kind: 'weight', value: curW, previous: maxW, label: `Record de charge · ${curW} kg` });
    if (curVol > maxVol && curVol > 0) badges.push({ kind: 'volume', value: curVol, label: `Record sur une série · ${curVol} kg×reps` });
    return badges;
  }

  // ---------- 6. Dashboard volume hebdomadaire ----------
  function weeklyVolume(refDate = new Date()) {
    const wk = startOfWeek(refDate).getTime();
    const counts = {}; DATA.MUSCLE_GROUPS.forEach(m => counts[m] = 0);
    for (const sess of S().sessions) {
      if (startOfWeek(new Date(sess.date)).getTime() !== wk) continue;
      for (const e of sess.entries) {
        const ex = S().ex(e.exId); if (!ex) continue;
        const nDone = e.sets.filter(s => s.done && (s.reps || 0) > 0 && s.type !== 'warm').length;
        if (counts[ex.musclePrimary] != null) counts[ex.musclePrimary] += nDone;
      }
    }
    return DATA.MUSCLE_GROUPS.map(m => {
      const sets = counts[m];
      let zone = 'low';                       // < zone réaliste
      if (sets >= 12 && sets <= 18) zone = 'ok';       // zone réaliste (déficit)
      else if (sets > 18 && sets <= 20) zone = 'high';  // haut de fourchette
      else if (sets > 20) zone = 'over';               // rendement décroissant
      else if (sets >= 8) zone = 'building';
      return { muscle: m, sets, zone };
    });
  }

  // ---------- durée + 15. recompo au temps disponible ----------
  function blockMinutes(ex, sets) { return sets * (restFor(ex) + 40) / 60; }
  function estimateMinutes(blocks) {
    let t = 5; // échauffement
    for (const b of blocks) { const ex = S().ex(b.exId); if (ex) t += blockMinutes(ex, b.sets); }
    return Math.round(t);
  }
  // Génère les blocs actifs d’un template (deload appliqué, exercices archivés retirés).
  function activeBlocks(template) {
    const dl = S().settings.deload;
    const deloadOn = dl.active && dl.activeUntil && Date.now() < new Date(dl.activeUntil).getTime();
    return template.blocks
      .map(b => { const ex = S().ex(b.exId); return ex && !ex.archived ? { exId: b.exId, sets: deloadOn ? Math.max(1, Math.round(b.sets * 0.6)) : b.sets } : null; })
      .filter(Boolean);
  }
  // Recompose pour tenir dans le budget : coupe les isolations d’abord, jamais les compounds.
  function recompose(blocks, budgetMin) {
    let cur = blocks.map(b => ({ ...b }));
    const dropped = [];
    const isoIdx = () => cur.map((b, i) => ({ i, role: S().ex(b.exId)?.role })).filter(x => x.role === 'isolation').map(x => x.i);
    while (estimateMinutes(cur) > budgetMin) {
      const iso = isoIdx();
      if (iso.length) { const i = iso[iso.length - 1]; dropped.push(S().ex(cur[i].exId)?.name); cur.splice(i, 1); continue; }
      // plus que des compounds : réduire les séries (jamais en dessous de 2), sinon stop
      let reduced = false;
      for (let i = cur.length - 1; i >= 1; i--) { if (cur[i].sets > 2) { cur[i].sets--; reduced = true; break; } }
      if (!reduced) break;
    }
    return { blocks: cur, dropped: dropped.filter(Boolean) };
  }

  // ---------- 2. Substitution intelligente ----------
  const FAMILY = { 'push-h': 'push', 'push-v': 'push', 'pull-h': 'pull', 'pull-v': 'pull', 'squat': 'legs', 'hinge': 'legs' };
  function substitutes(exId) {
    const src = S().ex(exId); if (!src) return [];
    const needElbowSafe = !!(src.elbowSensitive || src.elbowUnsafe);
    const cands = S().exercises.filter(e =>
      e.id !== exId && !e.archived && !e.elbowUnsafe &&
      (!needElbowSafe || !e.elbowUnsafe) &&
      (e.musclePrimary === src.musclePrimary || (e.muscleSecondary || []).includes(src.musclePrimary)));
    const scored = cands.map(e => {
      let sc = 0;
      if (e.musclePrimary === src.musclePrimary) sc += 4;
      if (e.pattern === src.pattern) sc += 3;
      else if (FAMILY[e.pattern] && FAMILY[e.pattern] === FAMILY[src.pattern]) sc += 1;
      if (e.equipment !== src.equipment) sc += 2; // "équipement différent de celui en cours"
      if (e.role === src.role) sc += 1;
      return { ex: e, score: sc };
    }).filter(x => x.score > 0);
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 3).map(x => x.ex);
  }

  // ---------- 7. Check-in fatigue → proposer 4 jours ----------
  function fatigueSuggests4Day() {
    if (S().settings.programId !== 'ppl6') return false; // repli spécifique PPL → Upper/Lower
    const withCk = S().sessions.filter(s => s.checkin);
    const last2 = withCk.slice(-2);
    if (last2.length < 2) return false;
    // check-in "faible" : énergie ou sommeil = 1 (bas)
    const weak = (c) => (c.energy === 1 || c.sleep === 1) && !c._seen;
    // consécutifs sur une semaine
    const within = new Date(last2[1].date) - new Date(last2[0].date) <= 7 * 864e5;
    return within && last2.every(s => weak(s.checkin));
  }

  // ---------- 9. Deload ----------
  // v28 : plus de deload au calendrier seul. Preuve : une semaine d'arrêt à mi-programme n'a apporté aucun gain
  // de muscle et un peu moins de force aux jambes (Coleman 2024, 39 pratiquants) ; le deload repose surtout sur
  // un consensus d'entraîneurs (Bell 2023, Delphi). On le propose donc sur signal : stagnation persistante sur
  // ≥ 2 exercices, ou ≥ 2 check-ins fatigués en 14 jours, et au moins 4 semaines depuis le dernier.
  function deloadStatus() {
    const dl = S().settings.deload;
    const weeks = Math.floor((Date.now() - new Date(dl.lastDeloadDate).getTime()) / (7 * 864e5));
    const active = dl.active && dl.activeUntil && Date.now() < new Date(dl.activeUntil).getTime();
    const snoozed = dl.snoozeUntil && Date.now() < new Date(dl.snoozeUntil).getTime();
    let stalled = 0, tired = 0, reason = null;
    if (weeks >= 4 && !active && !snoozed) {
      const recent = Date.now() - 42 * 864e5;
      stalled = loggedExercises().filter(x => new Date(x.date).getTime() >= recent && (stagnation(x.id) || {}).level === 'set').length;
      const since = Date.now() - 14 * 864e5;
      tired = S().sessions.filter(s => s.checkin && new Date(s.date).getTime() >= since && (s.checkin.energy === 1 || s.checkin.sleep === 1)).length;
      reason = stalled >= 2 ? 'stagnation' : tired >= 2 ? 'fatigue' : null;
    }
    return { weeks, due: !!reason, reason, stalled, tired, active };
  }

  // ---------- 17/18. régularité (4 dernières semaines) ----------
  function regularityDays(weeks = 4) {
    const done = new Set(S().sessions.map(s => new Date(s.date).toDateString()));
    const out = []; const today = new Date(); today.setHours(0, 0, 0, 0);
    for (let i = weeks * 7 - 1; i >= 0; i--) {
      const d = new Date(today); d.setDate(d.getDate() - i);
      out.push({ date: d, done: done.has(d.toDateString()) });
    }
    return out;
  }

  // ---------- Repos par exercice ----------
  // Priorité : réglage propre à l'exercice > réglage global par rôle (compound/isolation).
  function restFor(ex) {
    if (!ex) return 120;
    const own = +ex.restSec;
    if (own > 0) return own;
    return S().settings.restByRole[ex.role] || 120;
  }

  // ---------- Plate calculator : décompose une charge en disques par côté ----------
  function plateCalc(target, equipment) {
    if (equipment !== 'barre') return null;
    const bar = S().settings.barWeight || 20;
    const plates = (S().settings.plates || [25, 20, 15, 10, 5, 2.5, 1.25]).slice().sort((a, b) => b - a);
    let perSide = (target - bar) / 2;
    if (perSide < 0) return { bar, target, ok: false, tooLight: true, perSide: [] };
    const out = [];
    for (const p of plates) {
      const n = Math.floor(perSide / p + 1e-6);
      if (n > 0) { out.push({ plate: p, count: n }); perSide = +(perSide - n * p).toFixed(3); }
    }
    const loaded = bar + 2 * out.reduce((a, x) => a + x.plate * x.count, 0);
    return { bar, target, perSide: out, ok: Math.abs(loaded - target) < 0.01, loaded };
  }

  // ---------- Générateur de séries d'échauffement (ramp vers la charge de travail) ----------
  function warmupSets(workingWeight, equipment) {
    if (!workingWeight || workingWeight <= 0) return [];
    const pcts = [[0.5, 8], [0.7, 5], [0.85, 3]];
    const seen = new Set();
    const out = [];
    for (const [p, reps] of pcts) {
      const w = roundToIncrement(workingWeight * p, equipment);
      if (w > 0 && w < workingWeight && !seen.has(w)) { seen.add(w); out.push({ weight: w, reps, rir: null, done: false, type: 'warm' }); }
    }
    return out;
  }

  // ---------- Séries temporelles pour les graphes de progression ----------
  function e1rmSeries(exId) {
    return occurrences(exId).map(o => {
      const sets = doneSets(o.entry);
      if (!sets.length) return null;
      let best = sets[0];
      for (const s of sets) if (e1rm(s.weight, s.reps) > e1rm(best.weight, best.reps)) best = s;
      return { date: o.date, value: +e1rm(best.weight, best.reps).toFixed(1), top: { weight: best.weight, reps: best.reps },
        volume: sets.reduce((a, s) => a + (s.weight || 0) * (s.reps || 0), 0) };
    }).filter(Boolean);
  }

  // Exercices déjà loggés (pour la liste de l'onglet Progrès), triés par récence.
  function loggedExercises() {
    const last = {};
    for (const sess of S().sessions) for (const e of sess.entries)
      if (e.sets.some(s => s.done && s.type !== 'warm')) last[e.exId] = sess.date;
    return Object.keys(last).map(id => ({ id, date: last[id], ex: S().ex(id) }))
      .filter(x => x.ex).sort((a, b) => b.date.localeCompare(a.date));
  }

  // ---------- Bande de régularité (positive, jamais punitive) ----------
  function consistencyWeeks(n = 8) {
    const trained = new Set(S().sessions.map(s => startOfWeek(new Date(s.date)).getTime()));
    const now = startOfWeek(new Date()).getTime();
    const weeks = [];
    for (let i = n - 1; i >= 0; i--) weeks.push({ trained: trained.has(now - i * 7 * 864e5) });
    // "run" = semaines actives d'affilée ; la semaine en cours non encore entraînée ne casse rien.
    let run = 0, grace = false;
    for (let i = weeks.length - 1; i >= 0; i--) {
      if (weeks[i].trained) run++;
      else if (i === weeks.length - 1 && !grace) { grace = true; continue; }
      else break;
    }
    return { weeks, run };
  }

  // ---------- Calibration du RIR (le RIR est peu fiable, surtout chez le débutant) ----------
  // Événement de calibration : une série menée à l'échec (type 'fail') ou en AMRAP a un
  // RIR réel ≈ 0. Le RIR annoncé sur cette série mesure donc l'erreur d'estimation.
  function rirCalibration() {
    const events = [];
    for (const sess of S().sessions) for (const e of (sess.entries || [])) for (const s of e.sets) {
      if (s.done && (s.type === 'fail' || s.type === 'amrap') && s.rir != null) events.push(s.rir);
    }
    const recent = events.slice(-12);
    if (recent.length < 3) return { samples: recent.length };
    const bias = +(recent.reduce((a, b) => a + b, 0) / recent.length).toFixed(1);
    return { samples: recent.length, bias };
  }

  // ---------- Suivi corporel ----------
  // ---------- Profil : IMC, rapport tour de taille / taille, poids cible ----------
  // IMC = kg / m². Classes OMS adultes. Ne distingue pas muscle et gras : toujours affiché avec
  // cet avertissement, et le rapport tour de taille / taille (NICE NG246) quand il est mesuré.
  function bmi(kg, heightCm) {
    if (!(kg > 0) || !(heightCm > 0)) return null;
    const v = kg / Math.pow(heightCm / 100, 2);
    const cls = v < 18.5 ? { k: 'under', label: 'Insuffisance pondérale' } : v < 25 ? { k: 'normal', label: 'Corpulence normale' }
      : v < 30 ? { k: 'over', label: 'Surpoids' } : { k: 'obese', label: 'Obésité' };
    return { value: +v.toFixed(1), ...cls };
  }
  function waistToHeight(waistCm, heightCm) {
    if (!(waistCm > 0) || !(heightCm > 0)) return null;
    const v = waistCm / heightCm;
    const cls = v < 0.4 ? { k: 'low', label: 'Très bas' } : v < 0.5 ? { k: 'ok', label: 'Pas de risque accru' }
      : v < 0.6 ? { k: 'raised', label: 'Adiposité centrale accrue' } : { k: 'high', label: 'Adiposité centrale élevée' };
    return { value: +v.toFixed(2), ...cls };
  }
  // Pente du poids en kg/semaine : régression linéaire sur la fenêtre récente (les pesées
  // quotidiennes bruitent de ±1 kg ; la dernière pesée seule ne dit rien de la tendance).
  // null si moins de 3 pesées ou une fenêtre de moins de 7 jours.
  function weightSlope(days, measurements = S().body) {
    days = days || 28;
    const pts = (measurements || []).filter(e => e.weight != null).map(e => ({ t: new Date(e.date).getTime() / 864e5, w: +e.weight })).sort((a, b) => a.t - b.t);
    if (!pts.length) return null;
    const end = pts[pts.length - 1].t;
    const win = pts.filter(p => p.t >= end - days);
    if (win.length < 3 || end - win[0].t < 7) return null;
    const n = win.length, mt = win.reduce((a, p) => a + p.t, 0) / n, mw = win.reduce((a, p) => a + p.w, 0) / n;
    let num = 0, den = 0; for (const p of win) { num += (p.t - mt) * (p.w - mw); den += (p.t - mt) * (p.t - mt); }
    if (!den) return null;
    return { perWeek: +(num / den * 7).toFixed(2), points: n, spanDays: Math.round(end - win[0].t) };
  }
  // Projection vers le poids cible à partir de la tendance réelle. Statuts :
  // none (pas de cible) · noweight · reached (±0,5 kg) · insufficient · flat · wrongway · ontrack.
  function targetProjection() {
    const p = S().settings.profile || {}; const target = +p.targetWeightKg;
    if (!(target > 0)) return { status: 'none' };
    const ws = (S().body || []).filter(e => e.weight != null).sort((a, b) => a.date.localeCompare(b.date));
    if (!ws.length) return { status: 'noweight', target };
    const cur = +ws[ws.length - 1].weight, remaining = +(target - cur).toFixed(1);
    if (Math.abs(remaining) <= 0.5) return { status: 'reached', target, cur, remaining };
    const sl = weightSlope(28);
    if (!sl) return { status: 'insufficient', target, cur, remaining };
    const pace = cur ? Math.abs(sl.perWeek) / cur * 100 : 0; // % du poids de corps / semaine
    if (Math.abs(sl.perWeek) < 0.05) return { status: 'flat', target, cur, remaining, slope: sl, pace };
    if (Math.sign(sl.perWeek) !== Math.sign(remaining)) return { status: 'wrongway', target, cur, remaining, slope: sl, pace };
    const weeks = Math.abs(remaining / sl.perWeek);
    const date = new Date(Date.now() + weeks * 7 * 864e5);
    return { status: 'ontrack', target, cur, remaining, slope: sl, pace, weeks: +weeks.toFixed(1), date };
  }

  function bodyStats() {
    const list = (S().body || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    if (!list.length) return { count: 0, series: [], latest: null };
    const withW = list.filter(e => e.weight != null);
    const latest = list[list.length - 1];
    const series = withW.map(e => e.weight);
    let delta = null, spanDays = null;
    if (withW.length >= 2) {
      const ref = withW[0];
      delta = +(withW[withW.length - 1].weight - ref.weight).toFixed(1);
      spanDays = Math.round((new Date(withW[withW.length - 1].date) - new Date(ref.date)) / 864e5);
    }
    return { count: list.length, series, latest, delta, spanDays, weightCount: withW.length };
  }

  window.Logic = {
    e1rm, roundToIncrement, startOfWeek, occurrences, lastOccurrence, doneSets,
    progression, stagnation, prForEntry, weeklyVolume, estimateMinutes, activeBlocks,
    recompose, substitutes, fatigueSuggests4Day, deloadStatus, regularityDays,
    restFor, plateCalc, warmupSets, e1rmSeries, loggedExercises, consistencyWeeks, bodyStats, rirCalibration, bmi, waistToHeight, weightSlope, targetProjection,
  };
})();

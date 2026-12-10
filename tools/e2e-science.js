/* e2e-science.js — le « pourquoi » : fiches exercices, ordre des séances, programmes, principes, migration v3 (v24).
   Usage : python3 -m http.server 8765 &   puis   node tools/e2e-science.js <dossier-captures> */
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || '.';
  const browser = await chromium.launch(); let pass = 0, fail = 0; const errors = [];
  const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
  const URL = 'http://localhost:8765/index.html';
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
    const tap = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(420); };
    const ev = (f, a) => page.evaluate(f, a);
    await page.goto(URL); await page.waitForSelector('#onboard');
    await tap('[data-action="onb-skip"]');

    // 1) données : chaque exercice de base a sa fiche, chaque référence existe, chaque séance a une raison par étape
    const chk = await ev(() => {
      const bad = [];
      for (const e of DATA.BASE_EXERCISES) { const s = SCIENCE.EX[e.id]; if (!s) { bad.push('fiche ' + e.id); continue; }
        if (!SCIENCE.LEVEL[s.ev[0]]) bad.push('niveau ' + e.id); if (!SCIENCE.LEN_TXT[s.len]) bad.push('len ' + e.id);
        for (const r of s.ev.slice(2)) if (!SCIENCE.REFS[r]) bad.push('ref ' + r); }
      for (const p of DATA.PROGRAMS) { if (!SCIENCE.PROG[p.id]) bad.push('prog ' + p.id); else for (const r of SCIENCE.PROG[p.id].ev) if (!SCIENCE.REFS[r]) bad.push('ref ' + r);
        for (const t of p.sessions) { if (!SCIENCE.TPL[t.id]) bad.push('tpl ' + t.id);
          const rs = SCIENCE.steps(t.blocks, id => Store.State.ex(id)); if (rs.length !== t.blocks.length || rs.some(x => !x || /undefined/.test(x))) bad.push('steps ' + t.id);
          // cohérence : jamais un polyarticulaire après une isolation dans la même séance
          t.blocks.forEach(([id], i) => { for (let j = 0; j < i; j++) { const a = Store.State.ex(t.blocks[j][0]), b = Store.State.ex(id); if (a.role === 'isolation' && b.role === 'compound') bad.push('ordre ' + t.id); } }); } }
      return bad;
    });
    ok(chk.length === 0, 'données science complètes et cohérentes → ' + chk.slice(0, 5));
    ok((await ev(() => DATA.PROGRAMS.length)) === 10 && (await ev(() => ['ull4', 'fbs3', 'min2'].every(id => Store.State.programs[id] && Store.State.programs[id].length))), '3 nouveaux programmes installés');

    // sonde : un bouton data-action injecté, pour ouvrir une feuille sans dépendre de la navigation
    const probe = async (action, id) => { await ev(([a, i]) => { document.getElementById('probe')?.remove(); const b = document.createElement('button'); b.dataset.action = a; b.dataset.id = i; b.id = 'probe'; document.body.appendChild(b); b.click(); }, [action, id]); await page.waitForTimeout(450); };

    // 2) fiche exercice (même feuille que depuis la bibliothèque ou la séance)
    await tap('#tabbar [data-nav="train"]'); await tap('[data-action="lib-tab"][data-tab="exos"]');
    ok(await page.$('#app [data-action="illu-zoom"][data-id]'), 'bibliothèque : le nom ouvre la fiche');
    await probe('illu-zoom', 'triOverheadDb');
    const sheet = await page.textContent('.sheet');
    ok(/Muscles/.test(sheet) && /Pourquoi ce mouvement/.test(sheet) && /Preuve modérée/.test(sheet), 'fiche : muscles, mécanisme, niveau de preuve');
    ok(await page.$('.sheet .refs a[href*="35819335"]'), 'fiche : lien vers l’étude Maeo 2023');
    await page.screenshot({ path: `${out}/${scheme}-sci-exercise.png` });
    await tap('.sheet-close');

    // 3) programme : pourquoi / pour qui / limites / sources, puis principes
    await probe('prog-detail', 'ppl6');
    const t = await page.textContent('.sheet');
    ok(/Pour qui/.test(t) && /Limites/.test(t) && /Sources/.test(t), 'feuille programme : pour qui, limites, sources');
    ok(!/optimum prouvé/.test(t), 'plus d’« optimum prouvé » (contredit par les méta-analyses récentes)');
    await page.screenshot({ path: `${out}/${scheme}-sci-program.png` });
    await tap('.sheet [data-action="principles"]');
    ok((await page.$$('.sheet .card')).length === 9, 'feuille Comprendre : 9 principes');
    await page.screenshot({ path: `${out}/${scheme}-sci-principles.png` });

    // 3b) v28 : deload sur signal (plus au calendrier) et levier de stagnation près de l'échec
    const dz = await ev(() => {
      const S = Store.State; const keep = S.sessions.slice(); const dl0 = { ...S.settings.deload };
      const day = (n) => new Date(Date.now() - n * 864e5).toISOString();
      const ent = (exId, rir) => ({ exId, sets: [1, 2, 3].map(() => ({ weight: 60, reps: 8, rir, done: true, type: 'work' })) });
      S.settings.deload.lastDeloadDate = day(70); S.settings.deload.active = false; S.settings.deload.snoozeUntil = null;
      S.sessions = []; const calOnly = Logic.deloadStatus();
      S.sessions = [9, 5, 1].map((n, i) => ({ id: 900 + i, date: day(n), entries: [ent('gobletSquat', 0), ent('flatDbPress', 0)] }));
      const near = Logic.stagnation('gobletSquat'); const due = Logic.deloadStatus();
      S.sessions = [9, 5].map((n, i) => ({ id: 910 + i, date: day(n), entries: [ent('legExtension', 3)] }));
      const far = Logic.stagnation('legExtension');
      S.settings.deload.lastDeloadDate = day(10);
      S.sessions = [9, 5, 1].map((n, i) => ({ id: 920 + i, date: day(n), entries: [ent('gobletSquat', 0), ent('flatDbPress', 0)] }));
      const tooSoon = Logic.deloadStatus();
      S.sessions = keep; Object.assign(S.settings.deload, dl0);
      return { cal: calOnly.due, due: due.due, reason: due.reason, near: near && near.level, far: far && far.level, soon: tooSoon.due };
    });
    ok(dz.cal === false, 'deload : 10 semaines sans signal → pas de bannière (fin du calendrier seul)');
    ok(dz.due && dz.reason === 'stagnation', 'deload : 2 exercices bloqués près de l’échec → proposé');
    ok(dz.soon === false, 'deload : moins de 4 semaines depuis le dernier → pas proposé');
    ok(dz.near === 'set', 'stagnation à 0 RIR → levier volume direct (Refalo 2024)');
    ok(dz.far === 'rir', 'stagnation à 3 RIR → d’abord se rapprocher de l’échec');
    const pr = await page.textContent('.sheet');
    ok(/deload, sur signal/i.test(pr) && /pas forcément à l’échec/.test(pr), 'principes v28 affichés');
    await tap('.sheet-close');

    // 4) aperçu de séance : une raison par exercice
    await probe('preview-session', 'legsB');
    const n = await page.$$eval('.sheet .why-steps li', l => l.length);
    ok(n === 6, 'aperçu Legs B : 6 étapes expliquées → ' + n);
    const txt = await page.textContent('.sheet .why');
    ok(/Unilatéral/.test(txt) && /droit fémoral|flexion du genou/i.test(txt), 'raisons spécifiques (unilatéral, flexion du genou)');
    ok(!/deltoïde latéral.*a déjà aidé/.test(txt), 'pas de raisonnement faux sur les portions');
    await page.screenshot({ path: `${out}/${scheme}-sci-preview.png` });
    await tap('.sheet-close');

    // 5) séance modifiée : la logique rédigée disparaît, les règles restent
    const custom = await ev(() => { const t = { id: 'pushA', blocks: [{ exId: 'cableFly', sets: 3 }, { exId: 'flatDbPress', sets: 3 }] };
      return SCIENCE.steps(t.blocks, id => Store.State.ex(id)); });
    ok(/Ouverture sur une isolation/.test(custom[0]), 'séance perso : ouverture sur isolation reconnue');
    await ctx.close();
  }

  // 6) migration v2 → v3 : séance d'origine corrigée, séance modifiée préservée, nouveaux programmes ajoutés
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto(URL); await page.waitForSelector('#onboard'); await page.locator('[data-action="onb-skip"]').click(); await page.waitForTimeout(400);
    await page.evaluate(async () => {
      const P = Store.State.programs;
      const old = 'inclineDbPress,flatDbPress,cableFly,lateralRaiseDb,triPushdownRope,triOverheadDb'.split(',');
      P.ppl6.find(t => t.id === 'pushA').blocks = old.map(exId => ({ exId, sets: 3 }));
      // legsB modifiée par l'utilisateur (un exercice en plus)
      P.ppl6.find(t => t.id === 'legsB').blocks = 'rdl,hipThrust,lyingLegCurl,bulgarianSplit,seatedCalf,cableCrunch,backExtension'.split(',').map(exId => ({ exId, sets: 3 }));
      delete P.ull4; delete P.fbs3; delete P.min2;
      await Store._putMeta('programs', P); await Store._putMeta('programsVersion', 2);
    });
    await page.reload(); await page.waitForTimeout(900);
    const r = await page.evaluate(() => { const P = Store.State.programs; return {
      pushA: P.ppl6.find(t => t.id === 'pushA').blocks.map(b => b.exId).slice(-2).join(','),
      legsB: P.ppl6.find(t => t.id === 'legsB').blocks.length,
      fresh: ['ull4', 'fbs3', 'min2'].every(id => P[id] && P[id].length) }; });
    ok(r.pushA === 'triOverheadDb,triPushdownRope', 'migration : séance d’origine réordonnée');
    ok(r.legsB === 7, 'migration : séance modifiée par l’utilisateur préservée');
    ok(r.fresh, 'migration : nouveaux programmes ajoutés');
    await ctx.close();
  }
  console.log(`pass ${pass} fail ${fail}`, 'errors', errors.length, errors.slice(0, 5));
  await browser.close();
})();

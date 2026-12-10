/* e2e-goals.js — objectifs : création, suggestions, duo résultat+action, progression, échéance, célébration (v21).
   Usage : python3 -m http.server 8765 &   puis   node tools/e2e-goals.js <dossier-captures> */
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || '.';
  const browser = await chromium.launch(); let pass = 0, fail = 0; const errors = [];
  const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
    const tap = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(420); };
    const goals = () => page.evaluate(() => Store.State.goals);
    await page.goto('http://localhost:8765/index.html'); await page.waitForSelector('#onboard');
    await tap('[data-action="onb-skip"]');
    const D = 864e5;
    // historique : développé couché haltères 30 kg × 8 il y a 10 jours
    const addSess = (daysAgo, weight, reps, n = 1) => page.evaluate(async ([daysAgo, weight, reps, n]) => {
      for (let i = 0; i < n; i++) {
        const s = { id: Date.now() + Math.random(), date: new Date(Date.now() - daysAgo * 864e5 - i * 3600e3).toISOString(), name: 'Test', code: 'T',
          entries: [{ exId: 'flatDbPress', resolvedName: 'Développé couché haltères', musclePrimary: 'Pectoraux', sets: [{ weight, reps, done: true, type: 'normal' }, { weight, reps, done: true, type: 'normal' }], prs: [] }] };
        await Store.saveSession(s); Store.State.sessions.push(s);
      }
      Store.State.sessions.sort((a, b) => a.date.localeCompare(b.date));
    }, [daysAgo, weight, reps, n]);
    await addSess(10, 30, 8);
    await tap('#tabbar [data-nav="progress"]'); await tap('#tabbar [data-nav="home"]');

    // 1) invitation sur l'accueil
    ok(await page.$('#app [data-action="goal-new"]'), 'accueil : invitation à fixer un objectif');

    // 2) objectif de résultat (performance) → proposition du duo
    await tap('#app [data-action="goal-new"]');
    ok((await page.$$('[data-action="goal-type"]')).length === 5, '5 types proposés');
    await tap('[data-action="goal-type"][data-v="lift"]');
    const base = await page.evaluate(() => Goals.liftBest('flatDbPress', 'e1rm'));
    ok(Math.abs(base - 38) < 0.1, 'e1RM de départ 30×8 = 38 → ' + base);
    const sugg = +(await page.inputValue('#gf-target'));
    ok(sugg === 40, 'cible proposée +5 % arrondie à 2,5 : 40 → ' + sugg);
    // validation : cible sous l'actuel refusée
    await page.fill('#gf-target', '35'); await tap('[data-action="goal-create"]');
    ok((await goals()).length === 0, 'cible ≤ actuel refusée');
    // bascule de mesure → re-suggestion
    await page.selectOption('#gf-metric', 'load'); await page.waitForTimeout(350);
    ok(+(await page.inputValue('#gf-target')) === 32.5, 'mesure « charge » : 30 → 32,5');
    await page.selectOption('#gf-metric', 'e1rm'); await page.waitForTimeout(350);
    await page.fill('#gf-target', '40'); await tap('[data-action="goal-create"]');
    let g = await goals();
    ok(g.length === 1 && g[0].type === 'lift' && g[0].base === 38 && g[0].target === 40 && !!g[0].deadline, 'objectif perf créé avec base et échéance ' + JSON.stringify(g[0]));
    ok(await page.$('[data-action="goal-duo"]'), 'duo résultat + action proposé');
    await page.screenshot({ path: `${out}/${scheme}-goal-duo.png` });
    await tap('[data-action="goal-duo"]');
    g = await goals(); ok(g.length === 2 && g[1].type === 'freq', 'objectif de régularité ajouté par le duo');
    ok((await page.$$('#app .goal-row')).length === 2, 'accueil : 2 objectifs affichés');
    await page.locator('#app .goal-list').scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/${scheme}-goal-home.png` });

    // 3) progression partielle : 31 × 8 → e1RM 39,3 → (39,3 − 38) / 2 = 0,65
    await addSess(1, 31, 8);
    const p1 = await page.evaluate(() => Goals.progress(Store.State.goals[0]).p);
    ok(Math.abs(p1 - 0.65) < 0.02, 'progression partielle ≈ 65 % → ' + p1.toFixed(3));

    // 4) objectif de régularité : semaines validées depuis la création, non consécutives acceptées
    await page.evaluate(() => { const f = Store.State.goals[1]; f.perWeek = 2; f.weeks = 2; f.createdAt = new Date(Date.now() - 35 * 864e5).toISOString(); });
    await addSess(28, 20, 8, 2); // une semaine validée
    // semaine suivante vide (pause), puis une autre validée
    await addSess(14, 20, 8, 2);
    const fp = await page.evaluate(() => { const p = Goals.progress(Store.State.goals[1]); return { cur: p.cur, done: p.done }; });
    ok(fp.cur >= 2 && fp.done, 'régularité : 2 semaines validées malgré une pause → ' + JSON.stringify(fp));

    // 5) célébration au rendu suivant (une seule à la fois, puis l'autre)
    await tap('#tabbar [data-nav="progress"]'); await page.waitForTimeout(500);
    ok(await page.$('.goal-win'), 'célébration affichée');
    ok(!(await page.$('.goal-win .chip.pr')) && await page.evaluate(() => getComputedStyle(document.querySelector('.goal-win')).backgroundColor !== getComputedStyle(document.documentElement).getPropertyValue('--volt')), 'célébration sans volt');
    await page.waitForTimeout(1300); await page.screenshot({ path: `${out}/${scheme}-goal-win.png` });
    ok((await goals()).filter(x => x.achievedAt).length === 1, 'seul l’objectif de régularité est atteint');
    await tap('[data-action="close-sheet"]');
    // le lift : on dépasse la cible
    await addSess(0, 34, 8); // e1RM 43
    await tap('#tabbar [data-nav="home"]'); await page.waitForTimeout(500);
    ok(await page.$('.goal-win'), 'deuxième célébration (perf) au rendu suivant');
    const nWon = (await goals()).filter(x => x.achievedAt).length; ok(nWon === 2, 'deux objectifs atteints');
    await tap('[data-action="close-sheet"]');
    await tap('#tabbar [data-nav="progress"]'); await page.waitForTimeout(400);
    ok(!(await page.$('.goal-win')), 'pas de re-célébration');
    ok(/Atteints/.test(await page.textContent('#app')), 'section « Atteints » dans Progrès');

    // 6) « Fixer la suite » : repart de la nouvelle valeur
    await tap('#app .goal-row.achieved'); await tap('[data-action="goal-next"]');
    const next = +(await page.inputValue('#gf-target').catch(() => '0'));
    ok(next >= 45, 'suite proposée à partir du nouveau max → ' + next);
    await tap('.sheet-close');

    // 7) poids de corps : synchro avec le profil, échéance passée, prolongation, archivage, suppression
    await page.evaluate(async () => { const e = { id: Date.now(), date: new Date().toISOString(), weight: 82, measures: { taille: 90 } }; await Store.saveBody(e); Store.State.body.push(e); });
    await tap('#app [data-action="goal-new"]'); await tap('[data-action="goal-type"][data-v="weight"]');
    await page.fill('#gf-target', '78'); await tap('[data-action="goal-create"]');
    ok((await page.evaluate(() => Store.State.settings.profile.targetWeightKg)) === 78, 'poids cible du profil synchronisé');
    ok(await page.$('[data-action="goal-duo"]'), 'duo reproposé : plus aucun objectif d’action en cours');
    await page.evaluate(() => { const s = document.getElementById('sheet'); if (s) s.remove(); });
    const wid = await page.evaluate(() => Store.State.goals.find(g => g.type === 'weight').id);
    await page.evaluate(async (id) => { const g = Store.State.goals.find(x => x.id === id); g.deadline = new Date(Date.now() - 3 * 864e5).toISOString(); await Store.saveGoals(); }, wid);
    ok((await page.evaluate((id) => Goals.status(Store.State.goals.find(x => x.id === id)), wid)) === 'overdue', 'échéance passée détectée');
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="progress"]');
    await tap(`#app [data-action="goal-open"][data-id="${wid}"]`);
    ok(/n’est pas un verdict|pas un verdict/.test(await page.textContent('.sheet')), 'ton neutre sur l’échéance passée');
    await page.screenshot({ path: `${out}/${scheme}-goal-overdue.png` });
    await tap('[data-action="goal-extend"]');
    ok((await page.evaluate((id) => Goals.status(Store.State.goals.find(x => x.id === id)), wid)) === 'active', 'prolongation → de nouveau actif');
    await page.fill('#gd-target', '79'); await tap('[data-action="goal-adjust"]');
    ok((await page.evaluate(() => Store.State.settings.profile.targetWeightKg)) === 79, 'ajustement répercuté au profil');
    await tap('[data-action="goal-delete"]');
    ok((await goals()).some(x => x.id === wid), 'suppression demande confirmation');
    await tap('[data-action="goal-delete"]');
    ok(!(await goals()).some(x => x.id === wid), 'suppression confirmée');
    // persistance IndexedDB
    await page.reload(); await page.waitForTimeout(800);
    ok((await page.evaluate(() => Store.State.goals.length)) === 2, 'objectifs rechargés depuis IndexedDB');
    // validation régularité
    await tap('#tabbar [data-nav="progress"]');
    await tap('#app [data-action="goal-new"]'); await tap('[data-action="goal-type"][data-v="freq"]');
    await page.fill('#gf-per', '0'); await tap('[data-action="goal-create"]');
    ok((await goals()).length === 2, 'régularité : 0 séance/sem refusée');
    await tap('.sheet-close');
    await page.screenshot({ path: `${out}/${scheme}-goal-progress.png`, fullPage: true });
    await ctx.close();
  }
  // mouvement réduit : la célébration s'affiche sans animation
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://localhost:8765/index.html'); await page.waitForSelector('#onboard');
    await page.locator('[data-action="onb-skip"]').click(); await page.waitForTimeout(400);
    await page.evaluate(async () => {
      const e = { id: 1, date: new Date().toISOString(), weight: 80, measures: {} }; await Store.saveBody(e); Store.State.body.push(e);
      Store.State.goals.push(Goals.create('weight', { target: 80.3, base: 83 })); await Store.saveGoals();
    });
    await page.locator('#tabbar [data-nav="progress"]').click(); await page.waitForTimeout(600);
    ok(await page.$('.goal-win'), 'mouvement réduit : célébration présente');
    await page.screenshot({ path: `${out}/reduced-goal-win.png` });
    await ctx.close();
  }
  console.log(`pass ${pass} fail ${fail}`, 'errors', errors.length, errors.slice(0, 5));
  await browser.close();
})();

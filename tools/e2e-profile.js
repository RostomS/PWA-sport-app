/* e2e-profile.js — profil, IMC, tour de taille / taille, projection vers le poids cible (v19).
   Usage : python3 -m http.server 8765 &   puis   node tools/e2e-profile.js <dossier-captures> */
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
    const fill = async (sel, v) => { await page.fill(sel, v); await page.locator(sel).dispatchEvent('change'); await page.waitForTimeout(250); };
    await page.goto('http://localhost:8765/index.html'); await page.waitForSelector('#onboard');
    // onboarding : on passe l'objectif ? non → on le saute pour tester l'objectif manquant
    await tap('[data-action="onb-skip"]');
    await tap('#tabbar [data-nav="progress"]');
    ok(await page.$('[data-action="profile-open"]'), 'invite à renseigner la taille');
    await tap('[data-action="profile-open"]');
    await fill('[data-action="profile"][data-k="heightCm"]', '999'); ok(!(await page.evaluate(() => Store.State.settings.profile.heightCm)), 'taille hors bornes ignorée');
    await fill('[data-action="profile"][data-k="heightCm"]', '180');
    await fill('[data-action="profile"][data-k="targetWeightKg"]', '75');
    await page.selectOption('[data-action="profile"][data-k="sex"]', 'm'); await page.waitForTimeout(250);
    await fill('[data-action="profile"][data-k="birthYear"]', '1996');
    const prof = await page.evaluate(() => Store.State.settings.profile);
    ok(prof.heightCm === 180 && prof.targetWeightKg === 75 && prof.sex === 'm' && prof.birthYear === 1996, 'profil enregistré ' + JSON.stringify(prof));
    ok(await page.$('.warn-ink'), 'objectif manquant signalé');
    await tap('[data-action="profile-goal"][data-v="seche"]');
    ok((await page.evaluate(() => Store.State.settings.profile.goal)) === 'seche', 'objectif modifiable après onboarding');
    await tap('.sheet-close');
    // pesées sur 21 jours : 81 → 79 kg (≈ -0,67 kg/sem), tour de taille 86
    await page.evaluate(async () => {
      const now = Date.now();
      for (let i = 0; i < 8; i++) { const e = { id: now - i, date: new Date(now - (21 - i * 3) * 864e5).toISOString(), weight: +(81 - i * 2 / 7).toFixed(2), measures: i === 7 ? { taille: 86 } : {} }; await Store.saveBody(e); Store.State.body.push(e); }
    });
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="progress"]');
    const bmi = (await page.textContent('.card:has(.scale) .big-num')).trim();
    ok(bmi === '24,4', 'IMC 79/1.8² = 24,4 → ' + bmi);
    const whr = await page.evaluate(() => Logic.waistToHeight(86, 180).value); ok(whr === 0.48, 'taille/hauteur 0,48');
    ok((await page.$$('.scale')).length === 2, 'deux règles graduées');
    const pr = await page.evaluate(() => { const p = Logic.targetProjection(); return { s: p.status, w: p.weeks, sl: p.slope && p.slope.perWeek }; });
    ok(pr.s === 'ontrack' && Math.abs(pr.sl + 0.67) < 0.05 && pr.w > 5 && pr.w < 7, 'projection ' + JSON.stringify(pr));
    ok(/cible vers/.test(await page.textContent('.tgt')), 'date de cible affichée');
    await page.locator('.tgt').first().scrollIntoViewIfNeeded(); await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/${scheme}-profile-bmi.png` });
    // mauvaise direction : cible au-dessus en sèche
    await page.evaluate(() => { Store.State.settings.profile.targetWeightKg = 85; });
    ok((await page.evaluate(() => Logic.targetProjection().status)) === 'wrongway', 'mauvaise direction détectée');
    // trop peu de données
    await page.evaluate(() => { Store.State.body = Store.State.body.slice(-2); });
    ok((await page.evaluate(() => Logic.targetProjection().status)) === 'insufficient', 'données insuffisantes');
    await tap('#tabbar [data-nav="more"]'); ok(/Sèche · 180 cm/.test(await page.textContent('body')), 'résumé profil dans Réglages');
    await page.screenshot({ path: `${out}/${scheme}-profile-more.png` });
    await tap('[data-action="profile-open"]'); await page.screenshot({ path: `${out}/${scheme}-profile-sheet.png` });
    await ctx.close();
  }
  console.log(`pass ${pass} fail ${fail}`, 'errors', errors.length, errors.slice(0, 5));
  await browser.close();
})();

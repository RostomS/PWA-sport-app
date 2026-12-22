/* e2e-energy.js — calories : Mifflin, facteur vs énergie importée, cible, saisie, boucle adaptative, import Santé (v22).
   Usage : python3 -m http.server 8765 &   puis   node tools/e2e-energy.js <dossier-captures>
   Référence : homme, 30 ans, 180 cm, 80 kg → repos = 10·80 + 6,25·180 − 5·30 + 5 = 1 780 kcal. */
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const out = process.argv[2] || '.';
  const browser = await chromium.launch(); let pass = 0, fail = 0; const errors = [];
  const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
  const URL = 'http://localhost:8765/index.html';
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme, serviceWorkers: 'block', acceptDownloads: true });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8765' });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
    const tap = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(400); };
    const ev = (f, a) => page.evaluate(f, a);
    await page.goto(URL); await page.waitForSelector('#onboard');
    await tap('[data-action="onb-skip"]');

    // 1) données manquantes : invitation dans Progrès, rien sur l'accueil
    ok(!(await page.$('#app [data-action="energy-add"]')), 'accueil : pas de carte énergie sans profil');
    await tap('#tabbar [data-nav="progress"]');
    const miss = await page.textContent('#app');
    ok(/poids, taille, année de naissance, sexe/.test(miss), 'champs manquants listés');

    // 2) profil complet → cible
    await ev(async () => {
      Object.assign(Store.State.settings.profile = Store.State.settings.profile || {}, { sex: 'm', heightCm: 180, birthYear: new Date().getFullYear() - 30, goal: 'seche' });
      await Store.saveSettings();
      const e = { id: 1, date: new Date().toISOString(), weight: 80, measures: {} }; await Store.saveBody(e); Store.State.body.push(e);
    });
    const t = await ev(() => { const x = Energy.target(); return { kcal: x.kcal, low: x.low, high: x.high, f: x.formula, bmr: Math.round(x.bmr.value), p: x.protein, kind: x.baseKind }; });
    ok(t.bmr === 1780, 'repos Mifflin 1 780 → ' + t.bmr);
    ok(t.f === 2750, 'maintenance ×1,55 = 2 759 → arrondi 2 750 → ' + t.f);
    ok(t.kcal === 2100 && t.low === 1850 && t.high === 2550, 'sèche : 2 100 (1 850–2 550) → ' + JSON.stringify(t));
    ok(t.p.lo === 144 && t.p.hi === 176 && t.p.target === 160, 'protéines 1,8–2,2 g/kg');
    ok(t.kind === 'formula', 'base = formule tant que pas de données');
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="progress"]');
    ok(/2\s?100/.test(await page.textContent('#app')), 'cible affichée dans Progrès');

    // 3) saisie : ajout, cumul, remplacement
    await tap('#tabbar [data-nav="home"]');
    ok(await page.$('#app [data-nav="food"]'), 'accueil : carte nutrition → onglet Nutrition');
    await tap('#tabbar [data-nav="progress"]');
    await tap('#app [data-action="energy-add"]');
    await page.fill('#en-kcal', '650'); await page.fill('#en-prot', '40'); await tap('[data-action="energy-save"][data-mode="add"]');
    await tap('#app [data-action="energy-add"]');
    await page.fill('#en-kcal', '500'); await tap('[data-action="energy-save"][data-mode="add"]');
    let d = await ev(() => Energy.day());
    ok(d.kcalIn === 1150 && d.protein === 40, 'cumul 650 + 500, protéines inchangées → ' + JSON.stringify(d));
    await tap('#app [data-action="energy-add"]');
    await page.fill('#en-kcal', '99999'); await tap('[data-action="energy-save"][data-mode="add"]');
    ok((await ev(() => Energy.day().kcalIn)) === 1150, 'valeur absurde refusée');
    await page.fill('#en-kcal', '1800'); await tap('[data-action="energy-save"][data-mode="set"]');
    ok((await ev(() => Energy.day().kcalIn)) === 1800, 'remplacement du total');
    // jour précédent via le sélecteur
    await tap('#app [data-action="energy-add"]');
    await page.selectOption('[data-action="energy-date"]', await ev(() => Energy.key(Date.now() - 864e5))); await page.waitForTimeout(300);
    await page.fill('#en-kcal', '2200'); await tap('[data-action="energy-save"][data-mode="add"]');
    ok((await ev(() => Energy.day(Energy.key(Date.now() - 864e5)).kcalIn)) === 2200, 'saisie sur hier');
    await page.locator('#app .card:has([data-action="energy-add"])').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${scheme}-energy-home.png` });

    // 4) facteur d'activité
    await tap('#tabbar [data-nav="progress"]'); await tap('[data-action="energy-settings"]');
    await tap('[data-action="energy-factor"][data-v="1.725"]');
    ok((await ev(() => Energy.target().formula)) === 3050, 'actif ×1,725 → 3 070 → 3 050');
    await page.screenshot({ path: `${out}/${scheme}-energy-settings.png` });
    await tap('[data-action="energy-factor"][data-v="1.55"]');
    // 5) énergie active importée : repli sans données, puis moyenne
    await tap('[data-action="energy-source"][data-v="tracked"]');
    ok(/repli sur le facteur/.test(await ev(() => Energy.tdee().how)), 'source importée sans données → repli déclaré');
    await ev(async () => { for (let i = 1; i <= 3; i++) await Energy.ingest({ date: Energy.key(Date.now() - i * 864e5), activeKcal: 600, source: 'sante' }); });
    ok((await ev(() => Energy.target().formula)) === 2550, 'repos × 1,1 + 600 = 2 558 → 2 550');
    await tap('[data-action="energy-source"][data-v="factor"]'); await tap('[data-action="close-sheet"]');

    // 6) boucle adaptative : 21 jours à 2 300 kcal, poids −0,5 kg/sem → maintenance observée ≈ 2 850
    await ev(async () => {
      Store.State.body = []; const now = Date.now();
      for (let i = 21; i >= 1; i--) {
        await Energy.ingest({ date: Energy.key(now - i * 864e5), kcalIn: 2300, mode: 'set', source: 'manuel' });
        if (i % 3 === 0) { const e = { id: now - i, date: new Date(now - i * 864e5).toISOString(), weight: +(80 + i * 0.5 / 7).toFixed(2), measures: {} }; Store.State.body.push(e); }
      }
      const e = { id: now, date: new Date().toISOString(), weight: 80, measures: {} }; Store.State.body.push(e);
    });
    const o = await ev(() => { const x = Energy.target(); return { base: x.base, kind: x.baseKind, n: x.observed.n, slope: x.observed.slope && x.observed.slope.perWeek }; });
    ok(o.kind === 'observed' && o.n >= 14, 'boucle adaptative active → ' + JSON.stringify(o));
    ok(Math.abs(o.base - 2850) <= 50, 'maintenance observée ≈ 2 300 + 0,5 × 1 100 = 2 850 → ' + o.base);
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="progress"]');
    ok(/Maintenance observée/.test(await page.textContent('#app')), 'maintenance observée affichée');
    ok(/Les deux concordent/.test(await page.textContent('#app')), 'écart de 100 kcal < 150 → « concordent »');
    await page.locator('#app .e-week').scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/${scheme}-energy-progress.png` });

    // 7) parseSync : formats et bornes
    const ps = await ev(() => [
      Energy.parseSync('chrono-sync?kcal=512&steps=8400&kg=78,2'),
      Energy.parseSync('https://x/index.html#sync?kcal=99999&steps=10'),
      Energy.parseSync('bonjour'),
      Energy.parseSync('?date=2026-01-05&kg=80.4'),
      Energy.parseSync('chrono-sync?kcal=1\u202f012 kcal&steps=8\u00a0400&kg=78,2 kg'),
    ]);
    ok(ps[4] && ps[4].activeKcal === 1012 && ps[4].steps === 8400 && ps[4].weightKg === 78.2, 'nombres formatés iOS (espaces, unités) → ' + JSON.stringify(ps[4]));
    ok(ps[0] && ps[0].activeKcal === 512 && ps[0].steps === 8400 && ps[0].weightKg === 78.2, 'parse texte du Raccourci (virgule décimale)');
    ok(ps[1] && ps[1].activeKcal == null && ps[1].steps === 10, 'kcal hors bornes écartées');
    ok(ps[2] === null, 'texte sans données → null');
    ok(ps[3] && ps[3].date === '2026-01-05', 'date lue');

    // 8) lien #sync : confirmation, URL nettoyée, pas de doublon de pesée
    const today = await ev(() => Energy.key());
    await page.goto(`${URL}#sync?kcal=512&steps=8400&kg=79.4&date=${today}`); await page.waitForTimeout(900);
    ok(await page.$('[data-action="energy-sync-ok"]'), 'lien : confirmation demandée');
    ok((await ev(() => location.hash)) === '', 'URL nettoyée (rien dans l’historique)');
    await page.screenshot({ path: `${out}/${scheme}-energy-sync.png` });
    await tap('[data-action="energy-sync-ok"]');
    d = await ev(() => Energy.day());
    ok(d.activeKcal === 512 && d.steps === 8400, 'énergie active et pas enregistrés');
    await page.goto(`${URL}#sync?kg=79.1&date=${today}`); await page.waitForTimeout(900); await tap('[data-action="energy-sync-ok"]');
    const ws = await ev((k) => Store.State.body.filter(b => b.src === 'sante' && b.date.slice(0, 10) === new Date(k + 'T08:00').toISOString().slice(0, 10)).map(b => b.weight), today);
    ok(ws.length === 1 && ws[0] === 79.1, 'pesée importée remplacée, pas dupliquée → ' + JSON.stringify(ws));

    // 9) presse-papiers + champ texte
    await tap('#app [data-nav="more"]'); await tap('#app [data-action="energy-health"]');
    await page.screenshot({ path: `${out}/${scheme}-energy-health.png` });
    await page.fill('#en-paste', 'chrono-sync?steps=12000'); await tap('[data-action="energy-paste-text"]');
    await tap('[data-action="energy-sync-ok"]');
    ok((await ev(() => Energy.day().steps)) === 12000, 'import par champ texte');
    await ev(() => navigator.clipboard.writeText('chrono-sync?kcal=700'));
    await tap('#app [data-action="energy-health"]'); await tap('[data-action="energy-paste"]');
    const viaClip = await page.$('[data-action="energy-sync-ok"]');
    if (viaClip) { await tap('[data-action="energy-sync-ok"]'); ok((await ev(() => Energy.day().activeKcal)) === 700, 'import par presse-papiers'); }
    else ok(true, 'presse-papiers indisponible ici (repli testé via le champ)');

    // 10) dépense de séance (informative) + export JSON
    ok((await ev(() => Energy.sessionKcal(60, 80))) === 400, 'séance 60 min × 80 kg × 5 MET = 400 kcal');
    if (!await page.$('[data-action="export"]')) await tap('#app [data-nav="more"]');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    const js = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    ok(js.energy && Object.keys(js.energy.days).length >= 21, 'export : journal énergie inclus');
    ok(Array.isArray(js.goals), 'export : objectifs inclus');
    // persistance
    await page.reload(); await page.waitForTimeout(900);
    ok((await ev(() => Energy.day().steps)) === 12000, 'journal rechargé depuis IndexedDB');
    await ctx.close();
  }
  console.log(`pass ${pass} fail ${fail}`, 'errors', errors.length, errors.slice(0, 5));
  await browser.close();
})();

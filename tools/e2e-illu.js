/* e2e-illu.js — bibliothèque d'illustrations Everkinetic (v20).
   Usage : python3 -m http.server 8765 &   puis   node tools/e2e-illu.js <dossier-captures> */
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || '.';
  const browser = await chromium.launch(); let pass = 0, fail = 0; const errors = [], bad = [];
  const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
  for (const [scheme, rm] of [['light', false], ['dark', false], ['dark', true]]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: scheme, reducedMotion: rm ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
    const page = await ctx.newPage(); const tag = scheme + (rm ? '-rm' : '');
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (/illu\/(ek|repdb)/.test(r.url()) && r.status() !== 200) bad.push(r.status() + ' ' + r.url()); });
    const tap = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(450); };
    await page.goto('http://localhost:8765/index.html'); await page.waitForSelector('#onboard');
    await tap('[data-action="onb-skip"]');
    await tap('[data-action="start-picker"]'); await tap('[data-action="start"]'); await tap('[data-action="show-list"]');
    const n = await page.$$eval('.ex-card .illustration.rep', e => e.length), total = await page.$$eval('.ex-card', e => e.length);
    ok(n >= 4, `séance : ${n}/${total} illustrations de bibliothèque`);
    await page.waitForTimeout(400);
    ok(await page.$eval('.ex-card img.rep', async img => { await img.decode(); return img.naturalWidth > 0; }), 'illustration RepDB lisible');
    ok(await page.$eval('.ex-card img.rep', el => getComputedStyle(el).animationName === 'none'), 'poses fixes');
    await page.screenshot({ path: `${out}/${tag}-illu-session.png` });
    await tap('.ex-card .illu-btn'); ok(await page.$('#sheet .rep-poses img'), 'vue agrandie');
    await page.waitForTimeout(1600); await page.screenshot({ path: `${out}/${tag}-illu-zoom.png` });
    await tap('#sheet [data-action="edit-exercise"]'); ok(await page.$('#f-illu'), 'choix d’illustration dans le formulaire');
    await page.selectOption('#f-illu', 'none'); await page.waitForTimeout(200);
    ok(await page.$('#form-illu svg.illustration'), 'schéma maison choisi → aperçu');
    await page.selectOption('#f-illu', '0042'); await page.waitForTimeout(200);
    ok((await page.getAttribute('#form-illu .illustration', 'data-ek')) === '0042', 'image de bibliothèque choisie → aperçu');
    await tap('[data-action="save-exercise"]');
    ok((await page.evaluate(() => Store.State.draft && Store.State.exercises.find(e => e.illu === '0042') ? 1 : 0)) === 1, 'choix enregistré');
    await tap('[data-action="abort"]'); await tap('[data-action="abort-confirm"]');
    await tap('#tabbar [data-nav="train"]'); await tap('[data-tab="exos"]');
    const lib = await page.$$eval('.lib-item .illustration.rep', e => e.length); ok(lib >= 35, 'bibliothèque : ' + lib + ' exos illustrés');
    ok(await page.$('.lib-item .illustration.ek'), 'variantes Everkinetic disponibles');
    await page.screenshot({ path: `${out}/${tag}-illu-library.png` });
    await tap('#app [data-nav="more"]'); ok(/Exercise data by RepDB/.test(await page.textContent('body')), 'crédits affichés');
    await page.waitForTimeout(3500); // préchargement hors-ligne
    await ctx.close();
  }
  console.log(`pass ${pass} fail ${fail}`, 'errors', errors.length, errors.slice(0, 5), 'images non servies', bad.length, bad.slice(0, 3));
  await browser.close();
})();

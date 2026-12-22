/* e2e-food.js — onglet Nutrition (v25) : base CIQUAL, journal par repas, macros, dépense (pas + séances), déficit,
   plan & projection, code-barres (Open Food Facts simulé), navigation par jour, mouvement réduit.
   Usage : python3 -m http.server 8765 &   puis   node tools/e2e-food.js <dossier-captures>
   Référence : homme, 30 ans, 180 cm, 80 kg → repos 1 780 kcal ; sèche 0,75 %/sem → cible 2 100 kcal. */
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || '.';
  const browser = await chromium.launch(); let pass = 0, fail = 0; const errors = [];
  const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
  const URL = 'http://localhost:8765/index.html';
  for (const [scheme, motion] of [['light', 'no-preference'], ['dark', 'reduce']]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, colorScheme: scheme, reducedMotion: motion, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push(e.message));
    // Open Food Facts simulé : pas de réseau externe pendant le test
    await page.route('https://world.openfoodfacts.org/**', r => {
      const u = r.request().url();
      if (u.includes('/3017620422003.json')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ status: 1, product: { product_name_fr: 'Pâte à tartiner', brands: 'Marque, Autre', serving_quantity: 15, nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, sugars_100g: 56.3 } } }) });
      return r.fulfill({ contentType: 'application/json', body: '{"status":0}' });
    });
    const tap = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(350); };
    const ev = (f, a) => page.evaluate(f, a);
    const shot = (n) => page.screenshot({ path: `${out}/food-${n}-${scheme}.png` });
    await page.goto(URL); await page.waitForSelector('#onboard');
    await tap('[data-action="onb-skip"]');

    // 1) onglet présent, 4 onglets, vue sans profil
    ok((await page.$$('#tabbar button')).length === 4, '4 onglets');
    await tap('#tabbar [data-nav="food"]');
    let txt = await page.textContent('#app');
    ok(/Nutrition/.test(txt) && /Petit-déjeuner/.test(txt) && /Collations/.test(txt), 'vue Nutrition : 4 repas');
    ok(/il manque poids, taille/.test(txt), 'profil manquant signalé, saisie possible');
    ok(/Pourquoi tu suis ce que tu manges/.test(txt), 'question de motivation au premier passage');
    if (scheme === 'light') { await tap('#app [data-action="food-motive"][data-v="skip"]'); ok(!/Pourquoi tu suis/.test(await page.textContent('#app')), 'motivation : passer'); }
    else {
      await tap('#app [data-action="food-motive"][data-v="silhouette"]');
      ok(/protéines d’abord/.test(await page.textContent('#sheet')), 'silhouette → proposition du mode protéines');
      await tap('#sheet [data-action="food-mode"][data-v="proteines"]');
      ok((await ev(() => Food.mode())) === 'proteines', 'mode protéines activé');
    }
    const tabFits = await ev(() => [...document.querySelectorAll('#tabbar button')].every(b => b.scrollWidth <= b.clientWidth + 1));
    ok(tabFits, 'libellés des 4 onglets sans débordement');

    // 2) profil → plan et macros
    await ev(async () => {
      Object.assign(Store.State.settings.profile = Store.State.settings.profile || {}, { sex: 'm', heightCm: 180, birthYear: new Date().getFullYear() - 30, goal: 'seche', targetWeightKg: 75 });
      await Store.saveSettings();
      const e = { id: 1, date: new Date().toISOString(), weight: 80, measures: {} }; await Store.saveBody(e); Store.State.body.push(e);
    });
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="food"]');
    if (scheme === 'dark') {
      txt = await page.textContent('#app');
      ok(/sur 160 g de protéines/.test(txt) && !(await page.$('#app .f-burn')) && !(await page.$('#app .f-macs')), 'mode protéines : anneau en grammes, calories masquées');
      await tap('#app [data-action="food-plan"]'); await tap('#sheet [data-action="food-mode"][data-v="complet"]');
      ok((await ev(() => Food.mode())) === 'complet' && /Dépense estimée/.test(await page.textContent('#app')), 'retour au suivi complet');
    }
    const pl = await ev(() => { const p = Food.plan(); return { kcal: p.kcal, p: p.p, c: p.c, f: p.f, perMeal: p.perMeal }; });
    ok(pl.kcal === 2100, 'cible sèche 2 100 → ' + pl.kcal);
    ok(pl.p === 160 && pl.f === 58 && pl.c === 235, 'macros 160 P / 235 G / 58 L → ' + JSON.stringify(pl));
    ok(pl.perMeal === 32, '0,4 g/kg par repas = 32 g');
    ok(await ev(() => /Murphy & Koehler/.test(Energy.target().rule)), 'déficit > 500 kcal/j signalé (Murphy & Koehler 2022)');
    txt = await page.textContent('#app');
    ok(/sur 2\s?100 kcal/.test(txt) && /reste 2\s?100/i.test(txt), 'anneau : 0 sur 2 100, reste 2 100');
    ok(/Objectif 75 kg/.test(txt) && /trop optimiste/.test(txt), 'projection dynamique vs règle naïve');
    await shot('empty');

    // 3) recherche CIQUAL → quantité → ajout
    await tap('#app [data-action="food-add"][data-meal="l"]');
    ok(await ev(() => document.activeElement && document.activeElement.id === 'f-q'), 'champ de recherche focalisé');
    await page.fill('#f-q', 'riz'); await page.waitForTimeout(900);
    const first = await page.locator('#f-res .f-it-n').first().textContent();
    ok(/^Riz blanc, cuit/.test(first), 'premier résultat « riz » : riz blanc cuit → ' + first);
    await shot('search');
    await tap('#f-res [data-action="food-pick"]');
    ok((await page.inputValue('#f-g')) === '200', 'portion par défaut : 1 assiette = 200 g');
    ok(/310/.test(await page.textContent('#f-prev')), 'aperçu 200 g riz = 310 kcal');
    await page.fill('#f-g', '150'); await page.waitForTimeout(200);
    ok(/233/.test(await page.textContent('#f-prev')), 'aperçu recalculé en direct (150 g = 233 kcal)');
    await tap('[data-action="food-step"][data-v="10"]');
    ok((await page.inputValue('#f-g')) === '160', 'bouton +10 g');
    await shot('qty');
    await tap('[data-action="food-qty-save"]');
    let k = await ev(() => Energy.key());
    let tot = await ev(() => Food.totals(Energy.key()));
    ok(tot.kcal === 248 && tot.n === 1, 'journal : 160 g riz = 248 kcal → ' + JSON.stringify(tot));
    let ed = await ev(() => Energy.day());
    ok(ed.kcalIn === 248 && ed.src === 'journal', 'totaux recopiés dans le journal énergie (boucle adaptative)');

    // 4) poulet + favori, puis modification et suppression
    await tap('#app [data-action="food-add"][data-meal="l"]');
    await page.fill('#f-q', 'poulet'); await page.waitForTimeout(500);
    ok(/Poulet, filet sans peau grillé/.test(await page.locator('#f-res .f-it-n').first().textContent()), 'poulet : filet grillé en tête');
    await tap('#f-res [data-action="food-pick"]');
    await tap('[data-action="food-fav"]');
    ok(await ev(() => Store.State.food.favs.length === 1), 'favori enregistré');
    await tap('[data-action="food-qty-save"]');
    tot = await ev(() => Food.totals(Energy.key(), 'l'));
    ok(tot.n === 2 && tot.p > 40, 'déjeuner : 2 aliments, protéines cumulées → ' + tot.p);
    txt = await page.textContent('#app');
    ok(/P \d+ g/.test(txt), 'protéines du repas affichées');
    ok(await page.$('#app .f-meal[data-meal="l"] .f-dot'), 'pastille : repas ≥ 0,4 g/kg de protéines');
    await tap('#app .f-meal[data-meal="l"] [data-action="food-entry"]');
    await page.fill('#f-g', '100'); await tap('[data-action="food-qty-save"]');
    ok((await ev(() => Food.list(Energy.key()).find(e => /^Riz/.test(e.name)).kcal)) === 155, 'modification : riz 100 g = 155 kcal');
    await tap('#app .f-meal[data-meal="l"] [data-action="food-entry"]');
    await tap('[data-action="food-del"]');
    ok((await ev(() => Food.list(Energy.key()).length)) === 1, 'suppression');
    // favoris dans la feuille
    await tap('#app [data-action="food-add"][data-meal="d"]');
    await tap('[data-action="food-tab"][data-v="fav"]');
    ok((await page.$$('#f-res [data-action="food-pick"]')).length === 1, 'onglet Favoris');
    await tap('[data-action="close-sheet"]'); await page.waitForTimeout(300);

    // 5) ajout rapide + saisie Progrès redirigée vers le journal
    await tap('#app [data-action="food-add"][data-meal="d"]');
    await tap('[data-action="food-quick"]');
    await page.fill('#fq-n', 'Restaurant'); await page.fill('#fq-k', '850'); await page.fill('#fq-p', '45');
    await tap('[data-action="food-quick-save"]');
    tot = await ev(() => Food.totals(Energy.key()));
    ok(tot.n === 2 && tot.kcal > 850, 'ajout rapide comptabilisé');
    ok(/Restaurant/.test(await page.textContent('#app')), 'ajout rapide visible dans le Dîner');

    // 6) aliment personnel
    await tap('#app [data-action="food-add"][data-meal="s"]');
    await tap('[data-action="food-custom"]');
    await page.fill('#fc-n', 'Granola maison'); await page.fill('#fc-k', '450'); await page.fill('#fc-p', '12'); await page.fill('#fc-c', '60'); await page.fill('#fc-f', '18'); await page.fill('#fc-por', '50');
    await tap('[data-action="food-custom-save"]');
    ok((await page.inputValue('#f-g')) === '50', 'portion de l’aliment perso proposée');
    await tap('[data-action="food-qty-save"]');
    ok(await ev(() => Store.State.food.custom.length === 1 && Food.list(Energy.key()).some(e => e.name === 'Granola maison' && e.kcal === 225)), 'aliment perso : 50 g = 225 kcal');
    // garde-fou de saisie
    await tap('#app [data-action="food-add"][data-meal="s"]'); await tap('[data-action="food-custom"]');
    await page.fill('#fc-n', 'Faux'); await page.fill('#fc-k', '400'); await page.fill('#fc-p', '60'); await page.fill('#fc-c', '60'); await page.fill('#fc-f', '10');
    await tap('[data-action="food-custom-save"]');
    ok(await ev(() => Store.State.food.custom.length === 1), 'macros > 100 g pour 100 g refusées');
    await tap('[data-action="close-sheet"]'); await page.waitForTimeout(300);

    // 7) code-barres → Open Food Facts (simulé) → vérification → quantité
    await tap('#app [data-action="food-add"][data-meal="b"]');
    await tap('[data-action="food-barcode"]');
    await page.fill('#f-ean', '3017620422003'); await tap('[data-action="food-ean-go"]'); await page.waitForTimeout(400);
    ok((await page.inputValue('#fc-k')) === '539' && /Pâte à tartiner · Marque/.test(await page.inputValue('#fc-n')), 'produit OFF : valeurs reçues à vérifier');
    await tap('[data-action="food-custom-save"]');
    ok((await page.inputValue('#f-g')) === '15', 'portion étiquette (15 g)');
    await tap('[data-action="food-qty-save"]');
    ok(await ev(() => Store.State.food.custom.some(c => c.ean === '3017620422003')), 'produit mis en cache local');
    await tap('#app [data-action="food-add"][data-meal="b"]'); await tap('[data-action="food-barcode"]');
    await page.fill('#f-ean', '1234567890128'); await tap('[data-action="food-ean-go"]'); await page.waitForTimeout(400);
    ok(await page.$('#fc-k') && (await page.inputValue('#fc-ean')) === '1234567890128', 'produit inconnu → création manuelle pré-remplie');
    await tap('[data-action="close-sheet"]'); await page.waitForTimeout(300);

    // 8) pas + séance → dépense détaillée et déficit
    await tap('#app [data-action="food-steps"]');
    await page.fill('#f-steps', '10 000'); await page.waitForTimeout(150);
    ok(/7,5 km · ≈ 329 kcal/.test(await page.textContent('#f-steps-est')), 'pas : 10 000 → 7,5 km, 329 kcal (estimation en direct)');
    await tap('[data-action="food-steps-save"]');
    ok((await ev(() => Energy.day().steps)) === 10000, 'pas enregistrés');
    await ev(async () => { const s = { id: Date.now(), date: new Date().toISOString(), name: 'Push A', entries: [], durationMin: 60, cardio: null }; await Store.saveSession(s); Store.State.sessions.push(s); });
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="food"]');
    const burn = await ev(() => { const t = Food.totals(Energy.key()).kcal; const b = Energy.dayBurn(Energy.key(), t); return { total: Math.round(b.total), how: b.how, sess: b.act.sessKcal, steps: b.act.stepsKcal, tef: b.parts.find(p => p[0] === 'tef')[2], t }; });
    ok(burn.how === 'detail', 'mode par défaut : pas + séances');
    ok(burn.sess === 320, 'séance 60 min à 5 MET : (5−1)×80×1 h = 320 kcal net');
    ok(burn.steps === 329, 'pas 329 kcal');
    ok(burn.total === Math.round(1780 + burn.tef + 329 + 320), 'dépense = repos + digestion + pas + séance → ' + burn.total);
    txt = await page.textContent('#app');
    ok(/Push A · 60 min/.test(txt) && /≈ 320 kcal/.test(txt), 'séance du jour listée');
    ok(/Déficit du jour/.test(txt), 'déficit du jour affiché');
    await page.locator('#app .f-burn').scrollIntoViewIfNeeded(); await page.waitForTimeout(900);
    await shot('burn');
    // intensité
    await tap('#app [data-action="food-burn-info"]');
    await tap('[data-action="food-met"][data-v="3.5"]');
    ok((await ev(() => Energy.dayActivity(Energy.key()).sessKcal)) === 200, 'intensité modérée 3,5 MET → 200 kcal');
    await tap('[data-action="food-src"][data-v="factor"]');
    ok((await ev(() => Energy.dayBurn(Energy.key(), 0).how)) === 'factor', 'bascule facteur');
    await tap('#sheet [data-action="food-src"][data-v="detail"]'); await tap('#sheet [data-action="close-sheet"]'); await page.waitForTimeout(300);

    // 9) plan : rythme, macros réglées, retour auto
    await tap('#app [data-action="food-plan"]');
    await tap('[data-action="food-rate"][data-v="0.5"]');
    ok((await ev(() => Food.plan().kcal)) === 2300, 'rythme 0,5 %/sem → 2 300 kcal');
    await page.locator('#fp-p').fill('2.4'); await page.waitForTimeout(500);
    ok((await ev(() => Food.plan().p)) === 192, 'protéines réglées 2,4 g/kg = 192 g');
    await shot('plan');
    await tap('[data-action="food-plan-reset"]');
    ok((await ev(() => Food.plan().p)) === 160, 'retour aux réglages automatiques');
    await tap('[data-action="food-goal"][data-v="masse"]');
    ok((await ev(() => Food.plan().kcal)) > 2750, 'prise de masse : surplus');
    await tap('[data-action="food-goal"][data-v="seche"]'); await tap('[data-action="close-sheet"]'); await page.waitForTimeout(300);

    // 10) navigation par jour + « comme hier »
    await tap('#app [data-action="food-day"][data-d="-1"]');
    ok(/Hier/.test(await page.textContent('#app .f-day')), 'jour précédent');
    await tap('#app [data-action="food-add"][data-meal="b"]');
    await page.fill('#f-q', 'oeuf'); await page.waitForTimeout(400); await tap('#f-res [data-action="food-pick"]');
    ok((await page.inputValue('#f-g')) === '55', 'œuf : portion 1 œuf = 55 g');
    await tap('[data-action="food-qty-save"]');
    await tap('#app [data-action="food-day"][data-d="1"]');
    ok(await ev(() => !!document.querySelector('[data-action="food-day"][data-d="1"]').disabled), 'pas de jour futur');
    // petit-déjeuner d'aujourd'hui contient le produit OFF → « comme hier » absent ; on le vide pour tester
    await ev(async () => { const k = Energy.key(); for (const e of Food.list(k).filter(x => x.meal === 'b')) await Food.remove(k, e.id); });
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="food"]');
    await tap('#app [data-action="food-copy"][data-meal="b"]');
    ok((await ev(() => Food.list(Energy.key()).filter(e => e.meal === 'b').length)) === 1, '« comme hier » recopie le repas');

    // 11) semaine + accueil
    await page.locator('#app .f-week').scrollIntoViewIfNeeded(); await page.waitForTimeout(900);
    ok(await page.$('#app .f-week'), 'bilan de la semaine');
    await shot('week');
    await tap('#tabbar [data-nav="home"]');
    ok(/Nutrition · aujourd’hui/.test(await page.textContent('#app')), 'carte d’accueil nutrition');
    await tap('#app [data-nav="food"]');
    ok(await page.$('#app .f-ring'), 'carte d’accueil → onglet Nutrition');
    await page.waitForTimeout(1000);
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
    await shot('day');
    // export
    ok(await ev(() => !!Store.State.food.days[Energy.key()]), 'journal présent pour l’export');

    // 12) saisie express
    await tap('#app [data-action="food-add"][data-meal="s"]');
    await page.fill('#f-q', '200 g riz, 2 oeufs, 1,5 banane'); await page.waitForTimeout(400);
    ok(/Saisie express · 3 aliments/.test(await page.textContent('#f-res')), 'saisie express : 3 lignes reconnues');
    await shot('express');
    const before = await ev(() => Food.list(Energy.key()).length);
    await tap('[data-action="food-express-add"]');
    const sn = await ev(() => Food.list(Energy.key()).filter(e => e.meal === 's').map(e => e.name.split(',')[0] + ':' + e.g));
    ok((await ev(() => Food.list(Energy.key()).length)) === before + 3 && sn.includes('Oeuf dur:110') && sn.includes('Banane:180'), 'saisie express ajoutée (2 œufs = 110 g, 1,5 banane = 180 g) → ' + sn);

    // 13) recette depuis un repas
    await tap('#app [data-action="food-recipe"][data-meal="s"]');
    await page.fill('#fr-n', 'Bowl test'); await page.fill('#fr-g', '600'); await tap('[data-action="food-recipe-save"]');
    const rc = await ev(() => { const r = Store.State.food.custom.find(c => c.name === 'Bowl test'); const t = Food.totals(Energy.key(), 's'); return r && { per: r.per.kcal, exp: Math.round(t.kcal / 6), por: r.portionG, rec: r.recipe }; });
    ok(rc && rc.rec && rc.por === 600 && Math.abs(rc.per - rc.exp) <= 1, 'recette : kcal/100 g = total ÷ poids cuit → ' + JSON.stringify(rc));

    // 14) poids tendance
    await ev(async () => { const now = Date.now(); for (let i = 20; i >= 1; i--) { const e = { id: 900 + i, date: new Date(now - i * 864e5).toISOString(), weight: 81.5 - (20 - i) * 0.07 + (i % 3 ? 0.4 : -0.4), measures: {} }; await Store.saveBody(e); Store.State.body.push(e); } });
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="food"]');
    const tr = await ev(() => { const t = Energy.trend(); return { pw: t.perWeek, cur: t.cur }; });
    ok(tr.pw < 0 && tr.pw > -1, 'tendance : baisse lissée → ' + JSON.stringify(tr));
    ok(await page.$('#app .f-trend .ln'), 'courbe de tendance tracée');
    await page.locator('#app .f-trend').scrollIntoViewIfNeeded(); await page.waitForTimeout(1300); await shot('trend');

    // 15) bilan hebdomadaire : dû si ≥ 5 jours notés, propose ±150 max, verrouille la cible
    await ev(async () => { for (let i = 1; i <= 6; i++) await Energy.ingest({ date: Energy.key(Date.now() - i * 864e5), kcalIn: 2300, mode: 'set', source: 'manuel' }); });
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="food"]');
    const c = await ev(() => Energy.checkin());
    ok(c && c.due && Math.abs(c.delta) <= 150, 'bilan dû, pas ≤ 150 kcal → ' + JSON.stringify({ due: c && c.due, d: c && c.delta }));
    ok(/Bilan de la semaine/.test(await page.textContent('#app')), 'carte du bilan affichée');
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400); await shot('checkin');
    await tap('#app [data-action="food-checkin-ok"]');
    const lk = await ev(() => ({ t: Energy.target(), c: Energy.checkin() }));
    ok(lk.t.locked && lk.t.kcal === c.proposal && !lk.c.due, 'cible verrouillée jusqu’au prochain bilan');
    await ev(async () => { Store.State.settings.energy.rate = 1; await Store.saveSettings(); });
    ok(!(await ev(() => Energy.target().locked)), 'changer de rythme libère la cible');
    await ev(async () => { Store.State.settings.energy.rate = 0.5; await Store.saveSettings(); });

    // 15 bis) garde-fous du bilan : journée partielle ignorée, week-ends manquants → pas de baisse proposée
    const gp = await ev(async () => {
      const k = Energy.key(Date.now() - 3 * 864e5);
      Store.State.food.days[k] = [{ id: 1, meal: 'b', name: 'x', g: 100, kcal: 300, p: 10, c: 0, f: 0 }]; Food.syncDay(k);
      const partial = Energy.complete(k);
      Store.State.food.days[k].push({ id: 2, meal: 'l', name: 'y', g: 100, kcal: 900, p: 30, c: 0, f: 0 }); Food.syncDay(k);
      const full = Energy.complete(k);
      // 28 derniers jours : semaine notée bas, week-ends vides ; cible validée haute, bilan dû
      for (let i = 1; i <= 28; i++) { const t = Date.now() - i * 864e5, kk = Energy.key(t), dw = new Date(t).getDay();
        delete Store.State.food.days[kk]; Store.State.energy.days[kk] = (dw === 0 || dw === 6) ? {} : { kcalIn: 1700, src: 'manuel' }; }
      Object.assign(Store.State.settings.energy, { locked: { kcal: 2300, goal: 'seche', rate: 0.5, at: Energy.key(Date.now() - 8 * 864e5) }, lastCheckin: Energy.key(Date.now() - 8 * 864e5) });
      const a = Energy.checkin();
      for (let i = 1; i <= 28; i++) { const t = Date.now() - i * 864e5, dw = new Date(t).getDay(); if (dw === 0 || dw === 6) Store.State.energy.days[Energy.key(t)] = { kcalIn: 1700, src: 'manuel' }; }
      const b = Energy.checkin();
      return { partial, full, gapA: a.weekendGap, heldA: a.held, dA: a.delta, freshA: a.fresh, gapB: b.weekendGap, dB: b.delta };
    });
    ok(!gp.partial && gp.full, 'journée à un seul repas exclue de la maintenance observée');
    ok(gp.gapA && gp.heldA && gp.dA === 0, 'week-ends non notés : baisse retenue → ' + JSON.stringify(gp));
    ok(!gp.gapB && gp.dB < 0 && gp.dB >= -150, 'week-ends notés : baisse proposée, bornée à 150');
    await tap('#tabbar [data-nav="home"]');
    ok(/Bilan de la semaine/.test(await page.textContent('#app')), 'rappel du bilan sur l’accueil');
    await ev(async () => { Store.State.settings.energy.lastCheckin = Energy.key(); await Store.saveSettings(); });
    await tap('#tabbar [data-nav="food"]');

    // 16) pause de régime
    await tap('#tabbar [data-nav="home"]'); await tap('#tabbar [data-nav="food"]');
    await tap('#app [data-action="food-break"]');
    const br = await ev(() => { const t = Energy.target(); return { on: t.onBreak, eq: t.kcal === t.base }; });
    ok(br.on && br.eq, 'pause de régime : cible = maintenance');
    ok(/pause de régime/.test(await page.textContent('#app')), 'pause signalée');
    ok(!(await ev(() => Energy.checkin().due)), 'pas de bilan pendant la pause');
    await tap('#app [data-action="food-break-end"]');
    ok(!(await ev(() => Energy.target().onBreak)), 'reprise du déficit');

    // 17) mode pause du suivi
    await tap('#app [data-action="food-plan"]'); await tap('#sheet [data-action="food-mode"][data-v="pause"]');
    txt = await page.textContent('#app');
    ok(/Suivi en pause/.test(txt) && !/Petit-déjeuner/.test(txt), 'mode pause : rien à remplir');
    ok(await ev(() => Food.list(Energy.key()).length > 0), 'historique conservé pendant la pause');
    await tap('#app [data-action="food-mode"][data-v="complet"]');
    ok(/Petit-déjeuner/.test(await page.textContent('#app')), 'reprise du suivi');
    await ctx.close();
  }
  await browser.close();
  console.log('pass', pass, 'fail', fail, 'errors', errors.length, errors.slice(0, 5));
  process.exit(fail || errors.length ? 1 : 0);
})();

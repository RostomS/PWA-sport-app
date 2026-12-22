/* Lancer après python -m http.server 8765 --bind 127.0.0.1, dans un profil Playwright isolé. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

(async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ timezoneId: 'Europe/Paris', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const tap = action => page.locator('[data-action="' + action + '"]').first().click();
    const tab = name => page.locator('#tabbar [data-nav="' + name + '"]').click();
    const ready = () => page.waitForSelector('#tabbar button');
    await page.goto(process.env.CHRONO_TEST_URL || 'http://localhost:8765/index.html');
    await tap('onb-skip');
    await page.evaluate(async () => {
      await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Installation hors ligne incomplète')), 10000))]);
      const s = Store.State;
      const k = Energy.key();
      const meal = await Food.add(k, { name: 'Test', meal: 'l', kcal: 400, p: 20 });
      await Energy.ingest({ steps: 4200, source: 'manuel' });
      if (Energy.complete(k)) throw Error('Un repas isolé est devenu une journée complète');
      await Food.remove(k, meal.id);
      if (Energy.day().kcalIn != null || Energy.day().steps !== 4200) throw Error('Calories résiduelles');
      for (const weightKg of [80, 81]) await Energy.ingest({ source: 'sante', weightKg });
      if (s.body.length !== 1) throw Error('Mesure en double');
      const day = i => new Date(Date.now() - i * 864e5).toISOString();
      s.body = [104,97,90].map((n,i) => ({ date: day(n), weight: 82-i }));
      for (let i=1; i<=16; i++) s.energy.days[Energy.key(day(i))] = { kcalIn: 2200 };
      if (Energy.observed().value != null || Energy.trend().perWeek != null) throw Error('Pesées périmées');
      const exId = 'flatDbPress';
      const work = [{ done: true, weight: 60, reps: 8 }];
      if (Logic.prForEntry(exId, work).length) throw Error('Record sans référence');
      s.sessions = [4,3,2,1].map(n => ({ date: day(n), entries: [{exId, sets: n === 1 ? [{ ...work[0], type: 'warm' }] : work}] }));
      if (!Logic.progression(exId) || Logic.stagnation(exId).level !== 'info') throw Error('Échauffement ou RIR');
      const t = s.programs.ppl6[0];
      [t.blocks[4], t.blocks[5]] = [t.blocks[5], t.blocks[4]];
      t.name = 'Ma variante'; t.blocks[0].sets = 9;
      await Store.saveProgram(); await Store._putMeta('programsVersion', 2);
    });
    await page.reload(); await ready();
    assert.deepEqual(await page.evaluate(() => [Store.State.body.map(x => x.weight), Store.State.programs.ppl6[0].name, Store.State.programs.ppl6[0].blocks[0].sets]), [[81], 'Ma variante', 9]);
    await page.evaluate(() => Store.setProgram('fb3'));
    await page.reload(); await ready();
    await page.evaluate(() => Store.bumpToFront('fb_b'));
    await tap('start-picker');
    assert.match(await page.locator('[data-budget="25"]').innerText(), /37 MIN/i);
    await tap('close-sheet');
    await page.evaluate(() => Store.setProgram('fbs3'));
    await page.reload(); await ready();
    await tap('start-picker');
    for (let i=0; i<6; i++) await page.keyboard.press('Tab');
    assert(await page.evaluate(() => document.activeElement.closest('#sheet') !== null));
    await tap('start'); await tap('show-list');
    const log = async i => {
      await page.locator('[data-f="weight"][data-b="' + i + '"]').first().fill('20');
      await page.locator('[data-f="reps"][data-b="' + i + '"]').first().fill('8');
      await page.locator('[data-action="toggle-set"][data-b="' + i + '"]').first().click();
      await page.waitForSelector('.set-check.on[data-b="' + i + '"]');
    };
    await log(0);
    assert.equal(await page.locator('#timer').count(), 0);
    await log(1);
    await tap('timer-skip');
    await tab("home");
    await page.locator('#app [data-nav=more]').click();
    const download = page.waitForEvent('download');
    await tap('export');
    const snapshot = JSON.parse(fs.readFileSync(await (await download).path()));
    assert(snapshot.draft.blocks[0].sets[0].done);
    const upload = async data => {
      const picker = page.waitForEvent('filechooser');
      await tap('import');
      await (await picker).setFiles({name:'copie.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data))});
    };
    await page.evaluate(async data => {
      const bad = structuredClone(data); bad.exercises[0].name = 'Écriture interdite'; bad.sessions = null;
      let refused = false;
      try { await Store.restore(bad); } catch { refused = true; }
      if (!refused || (await Store._getAll('exercises')).some(e => e.name === 'Écriture interdite')) throw Error('Import partiel');
      const invalid = structuredClone(data); invalid.food.extra = () => {};
      try { await Store.restore(invalid); } catch { /* échec de clonage après clear */ }
      if (!(await Store._getAll('body')).length) throw Error('Transaction non annulée');
      await Store.saveBody({ id: 12, date: new Date().toISOString(), weight: 84 });
    }, snapshot);
    const legacy = { ...snapshot, _version: 1 };
    delete legacy.draft;
    await upload(legacy);
    await tap('close-sheet');
    assert.equal(await page.evaluate(async () => (await Store._getAll('body')).length), 2);
    await upload(snapshot);
    await Promise.all([page.waitForNavigation(), tap('restore-confirm')]);
    await ready();
    assert.deepEqual(await page.evaluate(() => [Store.State.body.length,Store.State.draft.blocks[0].sets[0].done]), [1,true]);
    await context.setOffline(true);
    await page.reload(); await ready();
    assert(await page.evaluate(async () => (await (await fetch('./proto/coach-silencieux.html')).text()).includes('getUserMedia')));
    assert.equal(await page.evaluate(async () => (await (await fetch('./data/ciqual.json')).json()).f.length),3175);
    await page.clock.install({ time: new Date('2026-04-04T15:00:00+02:00') });
    assert.equal(await page.evaluate(() => {
      Store.State.body = ['2026-03-26','2026-04-04'].map(date => ({ date:date+'T12:00', weight:80 }));
      return Energy.trend().series.at(-1).k;
    }), '2026-04-04');
    assert.deepEqual(errors, []);
    console.log('OK · données, migration, import, séries, focus, hors ligne et heure d’été');
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });

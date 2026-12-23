/* repro-audit.js — rejoue les défauts de l'AUDIT (v28) dans un vrai navigateur.
   Chaque contrôle décrit le comportement VOULU : « KO » = le défaut est encore là, « ok » = corrigé.
   Au v28 tous sont KO : c'est l'état de référence. La phase 0 de la refonte est finie quand tous sont ok.
   Usage : python3 -m http.server 8765 & node tools/repro-audit.js [B1 B4 …] */
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://localhost:8765/index.html';
const only = process.argv.slice(2);
const day = 864e5;

const T = [
  ['B1', 'Virgule décimale : « 22,5 » enregistré 22,5 et non 22', async (p) => {
    await startSession(p);
    await p.locator('input[data-b="0"][data-s="0"][data-f="weight"]').fill('22,5');
    await p.locator('input[data-b="0"][data-s="0"][data-f="reps"]').fill('8');
    await p.locator('.set-check[data-b="0"][data-s="0"]').click(); await p.waitForTimeout(300);
    await skipTimer(p); await finish(p);
    const w = await p.evaluate(() => Store.State.sessions.at(-1).entries[0].sets[0].weight);
    return [w === 22.5, w];
  }],
  ['B1b', 'Virgule décimale : pas de 2,5 kg et disques « 20, 10, 5, 2,5, 1,25 » compris', async (p) => {
    await nav(p, 'more');
    const inc = p.locator('input[data-action="increment"][data-k="barre"]'); await inc.fill('2,5'); await inc.blur();
    const pl = p.locator('input[data-action="plates-setting"]'); await pl.fill('20, 10, 5, 2,5, 1,25'); await pl.blur(); await p.waitForTimeout(200);
    const r = await p.evaluate(() => [Store.State.settings.increments.barre, Store.State.settings.plates]);
    return [r[0] === 2.5 && r[1].includes(1.25) && r[1].includes(2.5) && !r[1].includes(25), JSON.stringify(r)];
  }],
  ['B2', '✓ sans reps saisies : ce qui est affiché (10) est ce qui est enregistré', async (p) => {
    await seedLast(p, 30, 10); await startSession(p);
    const shown = await p.locator('input[data-b="0"][data-s="0"][data-f="reps"]').getAttribute('placeholder');
    await p.locator('.set-check[data-b="0"][data-s="0"]').click(); await p.waitForTimeout(300);
    const got = await p.evaluate(() => Store.State.draft.blocks[0].sets[0].reps);
    return [String(got) === String(shown), `affiché ${shown}, enregistré ${got}`];
  }],
  ['B3', 'Hausse de charge prescrite (30×10 → 32×7) : pas d’alerte « stagnation »', (p) => p.evaluate((day) => {
    const s = (id, n, w, r) => ({ id, date: new Date(Date.now() - n * day).toISOString(), entries: [{ exId: 'flatDbPress', sets: [1, 2, 3].map(() => ({ weight: w, reps: r, rir: 1, done: true, type: 'normal' })) }] });
    Store.State.sessions = [s(1, 9, 30, 10), s(2, 6, 32, 7)];
    const st = Logic.stagnation('flatDbPress'); return [!st, st && st.label];
  }, day)],
  ['B4', 'Tractions 6 → 8 → 10 reps au poids du corps : ni stagnation, ni deload', (p) => p.evaluate((day) => {
    const s = (id, n, r) => ({ id, date: new Date(Date.now() - n * day).toISOString(), entries: ['pullUp', 'chinUp'].map(exId => ({ exId, sets: [1, 2, 3].map(() => ({ weight: null, reps: r, rir: 2, done: true, type: 'normal' })) })) });
    Store.State.sessions = [s(1, 9, 6), s(2, 6, 8), s(3, 3, 10)]; Store.State.settings.deload.lastDeloadDate = new Date(Date.now() - 60 * day).toISOString();
    const st = Logic.stagnation('pullUp'), d = Logic.deloadStatus(); return [!st && !d.due, `stagnation: ${!!st}, deload proposé: ${d.due}`];
  }, day)],
  ['B5', 'Aucun exercice « à éviter » (coude) dans un programme intégré', (p) => p.evaluate(() => {
    const bad = DATA.PROGRAMS.flatMap(pr => pr.sessions.flatMap(t => t.blocks.filter(([id]) => Store.State.ex(id).elbowUnsafe).map(([id]) => `${t.id}/${id}`)));
    return [!bad.length, bad.join(', ')];
  })],
  ['B6', 'Séance reprise le lendemain : durée plausible', async (p) => {
    await startSession(p);
    await p.evaluate((day) => { const d = Store.State.draft; d.startedAt = typeof d.startedAt === 'number' ? d.startedAt - day : new Date(new Date(d.startedAt) - day).toISOString(); Object.assign(d.blocks[0].sets[0], { weight: 30, reps: 8, done: true }); }, day);
    await finish(p);
    const m = await p.evaluate(() => Store.State.sessions.at(-1).durationMin); return [m == null || m <= 240, `${m} min`];
  }],
  ['B7', 'Pesée importée deux fois le même jour : une seule après rechargement', async (p) => {
    await p.evaluate(async () => { await Energy.ingest({ weightKg: 80, source: 'sante' }); await new Promise(r => setTimeout(r, 20)); await Energy.ingest({ weightKg: 79, source: 'sante' }); });
    await p.reload(); await p.waitForTimeout(600);
    const n = await p.evaluate(() => Store.State.body.filter(x => x.src === 'sante').length); return [n === 1, `${n} pesées`];
  }],
  ['B8', 'Programme vidé de ses séances : l’app redémarre', async (p) => {
    await p.evaluate(async () => { for (const t of [...Store.currentOrder()]) await Store.removeTemplate(Store.State.settings.programId, t.id); });
    await p.reload(); await p.waitForTimeout(700);
    const n = await p.evaluate(() => document.getElementById('app').innerHTML.length); return [n > 0, n ? '' : 'écran bloqué, données inaccessibles'];
  }],
  ['B9', 'IMC 17,4 et cible à IMC 15,8 : pas de déficit prescrit sans garde-fou', (p) => p.evaluate(async () => {
    Store.State.settings.profile = { goal: 'seche', heightCm: 178, birthYear: 1996, sex: 'm', targetWeightKg: 50 };
    await Energy.ingest({ weightKg: 55, source: 'x' }); const t = Energy.target(); return [!(t.deficit > 0), `déficit prescrit : ${t.deficit} kcal/j`];
  })],
  ['B10', 'Première fois sur un exercice : pas de « record »', (p) => p.evaluate(() => {
    const r = Logic.prForEntry('hackSquat', [{ weight: 40, reps: 8, done: true, type: 'normal' }]); return [!r.length, r.map(x => x.label).join(' / ')];
  })],
  ['B11', 'Drop set ajouté : la hausse de charge méritée est quand même proposée', (p) => p.evaluate(() => {
    const m = Store.State.ex('flatDbPress').repMax;
    Store.State.sessions = [{ id: 1, date: new Date().toISOString(), entries: [{ exId: 'flatDbPress', sets: [1, 2, 3].map(() => ({ weight: 30, reps: m, done: true, type: 'normal' })).concat({ weight: 20, reps: 12, done: true, type: 'drop' }) }] }];
    const g = Logic.progression('flatDbPress'); return [g.type === 'load', g.label];
  })],
  ['B12', 'Remplacer un exercice en séance : la charge de l’ancien n’est pas recopiée', async (p) => {
    await startSession(p);
    await p.evaluate(() => Store.State.draft.blocks[1].sets.forEach(s => { s.weight = 34; }));
    await p.locator('[data-action="substitute"][data-b="1"]').click(); await p.waitForTimeout(300);
    await p.locator('[data-action="sub-once"]').first().click(); await p.waitForTimeout(300);
    const w = await p.evaluate(() => Store.State.draft.blocks[1].sets.map(s => s.weight)); return [!w.includes(34), JSON.stringify(w)];
  }],
  ['B13', 'Pesée de 784 kg refusée (ou à confirmer)', async (p) => {
    await p.evaluate(() => { const b = document.createElement('button'); b.dataset.action = 'body-add'; document.body.append(b); b.click(); }); await p.waitForTimeout(300);
    await p.locator('#bd-weight').fill('784'); await p.locator('[data-action="body-save"]').click(); await p.waitForTimeout(300);
    const w = await p.evaluate(() => (Store.State.body.at(-1) || {}).weight); return [w !== 784, `enregistré : ${w}`];
  }],
  ['B14', 'Nouvel exercice de base livré aux installations existantes', async (p) => {
    await p.evaluate(async () => { const db = await new Promise(r => { const q = indexedDB.open('chrono-musculation'); q.onsuccess = () => r(q.result); }); await new Promise(r => { const t = db.transaction('exercises', 'readwrite'); t.objectStore('exercises').delete('pullUp'); t.oncomplete = r; }); db.close(); });
    await p.reload(); await p.waitForTimeout(600);
    const ok = await p.evaluate(() => !!Store.State.ex('pullUp')); return [ok, ok ? '' : 'exercice absent après rechargement'];
  }],
  ['B15', 'Changement d’heure : 5 semaines entraînées sur 6 comptées', async (p) => {
    const r = await p.evaluate(() => { Store.State.sessions = ['2026-03-03', '2026-03-10', '2026-03-17', '2026-03-24', '2026-04-01'].map((d, i) => ({ id: i, date: new Date(d + 'T18:00').toISOString(), entries: [] })); return Logic.consistencyWeeks(6).weeks.filter(w => w.trained).length; });
    return [r === 5, `${r} comptée(s)`];
  }, { at: '2026-04-02T10:00:00+02:00' }],
  ['B16', 'Stockage persistant demandé au navigateur', async (p) => {
    const asked = await p.evaluate(() => !!window.__persistAsked); return [asked, asked ? '' : 'navigator.storage.persist() jamais appelé'];
  }],
];

async function startSession(p) { await p.locator('[data-action="start-picker"]').click(); await p.waitForTimeout(300); await p.locator('[data-action="start"][data-budget="60"]').click(); await p.waitForTimeout(350); }
async function skipTimer(p) { const s = p.locator('[data-action="timer-skip"]'); if (await s.count()) { await s.click(); await p.waitForTimeout(350); } }
async function finish(p) { await p.locator('[data-action="finish"]').click(); await p.waitForTimeout(400); await p.locator('[data-action="recap-continue"]').click(); await p.waitForTimeout(400); }
async function nav(p, r) { await p.locator(`[data-nav="${r}"]`).first().click(); await p.waitForTimeout(300); }
async function seedLast(p, w, r) {
  await p.evaluate(async ([w, r, day]) => { const t = Store.todayTemplate(); const s = { id: 1, date: new Date(Date.now() - 3 * day).toISOString(), templateId: t.id, name: t.name, code: t.code, durationMin: 60, entries: [{ exId: t.blocks[0].exId, prs: [], sets: [1, 2, 3, 4].map(() => ({ weight: w, reps: r, rir: 1, done: true, type: 'normal' })) }] }; await Store.saveSession(s); Store.State.sessions.push(s); }, [w, r, day]);
}

(async () => {
  const b = await chromium.launch();
  const run = async ([id, label, fn, opt = {}]) => { // un contexte neuf par contrôle : aucun ne dépend d'un autre
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block' });
    const p = await c.newPage(); p.setDefaultTimeout(8000);
    await p.addInitScript(() => { if (navigator.storage && navigator.storage.persist) { const o = navigator.storage.persist.bind(navigator.storage); navigator.storage.persist = () => { window.__persistAsked = true; return o(); }; } });
    try {
      if (opt.at) await p.clock.install({ time: new Date(opt.at) });
      await p.goto(URL); if (opt.at) await p.clock.runFor(1500);
      await p.waitForSelector('#onboard'); await p.locator('[data-action="onb-skip"]').click(); if (opt.at) await p.clock.runFor(800); else await p.waitForTimeout(300);
      const [ok, info] = await fn(p); return { id, label, ok, info };
    } catch (e) { return { id, label, ok: false, info: 'ERREUR DU SCRIPT : ' + e.message.split('\n')[0] }; } finally { await c.close(); }
  };
  const list = T.filter(t => !only.length || only.includes(t[0])); const res = [];
  for (let i = 0; i < list.length; i += 4) res.push(...await Promise.all(list.slice(i, i + 4).map(run)));
  for (const r of res) console.log(`${r.ok ? 'ok' : 'KO'}  ${r.id.padEnd(4)} ${r.label}${r.info && !r.ok ? '  → ' + r.info : ''}`);
  console.log(`\ncorrigés ${res.filter(r => r.ok).length} / ${res.length}`);
  await b.close();
})();

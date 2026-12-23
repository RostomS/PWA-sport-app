// node tools/e2e-repdb.js avec serveur HTTP sur le port 8765
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport:{width:360,height:780}, colorScheme:'dark', reducedMotion:'reduce' });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(12000);
    const tap = sel => page.locator(sel).first().click();
    await page.goto(process.env.CHRONO_TEST_URL || 'http://localhost:8765/index.html');
    await tap('[data-action="onb-skip"]');
    await page.waitForFunction(()=>navigator.serviceWorker.controller !== null);
    assert.deepEqual(await page.evaluate(()=>{
      const all = DATA.BASE_EXERCISES;
      return [REP_MOVES.size, all.filter(e=>ILLU.repFor(e)).length, all.filter(e=>ILLU.ekIdFor(e)).length,
        all.filter(e=>!ILLU.repFor(e)&&!ILLU.ekIdFor(e)).map(e=>e.id),
        !!ILLU.repFor({id:'facePull',illu:'none'}),ILLU.ekIdFor({id:'facePull',illu:'0042'})];
    }),[708,42,7,['cableLateralRaise','gluteHamRaise'],false,'0042']);
    assert.deepEqual(await page.evaluate(()=>['cableLateralRaise','gluteHamRaise'].map(id=>{
      const wrap=document.createElement('div');
      wrap.innerHTML=ILLU.forEx(Store.State.ex(id),true);
      return wrap.querySelectorAll('svg.diagram').length;
    })),[2,2]);
    await tap('#tabbar [data-nav=train]');
    await tap('[data-tab=exos]');
    await tap('[data-action=all-moves]');
    const search = q => page.fill('[data-action=move-search]', q);
    await search('epaule haltere');
    assert(await page.locator('[data-id=arnold-press]').count());
    await search('developpe couche');
    assert(await page.locator('[data-id=db-bench-press]').count());
    await search('');
    await page.selectOption('[data-action=move-category]','Cardio');
    assert.equal(await page.locator('.rep-grid button').count(),19);
    await page.selectOption('[data-action=move-category]','');
    await tap('[data-action=move-more]');
    assert.equal(await page.locator('.rep-grid button').count(),48);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await tap('[data-action=move-download]');
    await page.waitForFunction(()=> !document.querySelector('[data-action=move-download]').disabled,null,{timeout:120000});
    assert.match(await page.textContent('[data-action=move-download]'),/disponibles/);
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector('#tabbar [data-nav=train]');
    const count = await page.evaluate(async ()=>{
      const paths=[...REP_MOVES.values()].flatMap(m=>(m.single?['main']:['start','peak']).map(p=>'illu/repdb/'+m.id+'-'+p+'.webp'));
      for(let i=0;i<paths.length;i+=10) await Promise.all(paths.slice(i,i+10).map(async path=>{
        const img=new Image(); img.src=path; await img.decode();
        if(!img.naturalWidth || !img.naturalHeight) throw Error(path);
      }));
      return paths.length;
    });
    assert.equal(count,1231);
    await tap('#tabbar [data-nav=train]');
    await tap('[data-tab=exos]');
    await tap('[data-action=all-moves]');
    await search('arnold');
    await tap('[data-id=arnold-press]');
    assert.equal(await page.locator('#sheet .rep-poses img').count(),2);
    await tap('[data-action=move-add]');
    assert.equal(await page.inputValue('#f-muscle'),'Épaules');
    assert.equal(await page.inputValue('#f-illu'),'repdb:arnold-press');
    await tap('[data-action=save-exercise]');
    await page.waitForSelector('#sheet',{state:'detached'});
    await page.reload();
    await page.waitForFunction(()=>Store.State.exercises.some(e=>e.custom && e.illu==='repdb:arnold-press'));
    assert.deepEqual(errors,[]);
    console.log('OK · 708 mouvements, 1231 images décodées hors ligne, filtres, ajout et persistance');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});

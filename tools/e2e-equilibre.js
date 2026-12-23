const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch();
 try {
  for(const [width,scheme,rm] of [[360,'light',false],[390,'dark',false],[390,'light',true]]){
   const ctx=await browser.newContext({viewport:{width,height:844},reducedMotion:rm?'reduce':'no-preference',colorScheme:scheme,isMobile:true,hasTouch:true,serviceWorkers:'block'});
   const page=await ctx.newPage(),errs=[]; page.on('pageerror',e=>errs.push(e.message));page.setDefaultTimeout(5000);
   const tap=async sel=>{await page.locator(sel).first().click();await page.waitForTimeout(300)};
   const action=a=>tap('[data-action="'+a+'"]');
   const shot=async n=>{
    await page.waitForTimeout(220);
    const issues=await page.evaluate(()=>{
     const show=e=>e.offsetWidth&&e.offsetHeight&&!e.closest('[inert]');
     const key=e=>e.dataset.action||e.className||e.tagName;
     const controls=Array.from(document.querySelectorAll('button,[role=button],input:not([type=hidden]),select')).filter(show);
     return {bad:controls.filter(e=>e.offsetWidth<44||e.offsetHeight<44).map(key),overflow:controls.filter(e=>e.getBoundingClientRect().right>innerWidth+2||e.getBoundingClientRect().left< -2).map(key),small:[...new Set(Array.from(document.querySelectorAll('body *')).filter(e=>show(e)&&Array.from(e.childNodes).some(t=>t.nodeType===3&&t.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<13).map(key))].slice(0,10)};
    });
    assert.deepEqual(issues,{bad:[],overflow:[],small:[]},width+' '+n+' '+JSON.stringify(issues));
    if(!rm)await page.screenshot({path:(process.argv[2]||'.')+'/eq-'+scheme+'-'+n+'.png'});
    assert.deepEqual(errs,[]);
   };
   await page.goto('http://localhost:8765/index.html');await action('onb-skip');
   assert.equal(await page.locator('#tabbar button').count(),4);await shot('home');
   assert.ok(await page.locator('.session-name').evaluate(e=>e.offsetHeight<=parseFloat(getComputedStyle(e).lineHeight)+1));
   const inView=sel=>page.locator(sel).evaluate(e=>e.getBoundingClientRect().bottom<=document.querySelector('#tabbar').getBoundingClientRect().top && e.offsetWidth>0);
   for(let id of ['train','progress','volume','food','more','home']){
    await tap((['volume','more'].includes(id)?'#app ':'#tabbar ')+'[data-nav='+id+']');await shot(id);
    if(id==='volume'){
     await action('muscle');
     assert.equal(await page.locator('.eq-body g.selected').count(),1);
     assert.equal(await page.locator('.volume-cursor').isVisible(),true);
    }
    if(id==='food')assert.deepEqual(await page.locator('.f-add').evaluateAll(nodes=>nodes.map(e=>e.dataset.meal)),['b','l','s','d']);
   }
   await action('start-picker');await action('start');await shot('solo');
   assert.ok(await inView('.eq-confirm'));
   await page.evaluate(()=>{
    window.motionLog=[];
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,opts){window.motionLog.push(opts.duration);return animate.call(this,frames,opts)};
   });
   assert.equal(await page.locator('.ex-card').count(),1);
   const w=page.locator('.weight input');
   await w.fill('30,5');await tap('.weight [data-dir="1"]');assert.equal(await w.inputValue(),'32,5');
   await page.fill('.step.reps input','10');await page.fill('.step.rir input','2');await action('toggle-set');
   await page.waitForSelector('#timer');await shot('rest');
   assert.ok(await inView('.next-load'));
   assert.ok(await inView('[data-action=rest-size]'));
   await page.setViewportSize({width,height:740});
   assert.ok(await inView('.next-load'));
   await page.setViewportSize({width,height:844});
   assert.equal(await page.evaluate(()=>scrollY),0);
   assert.equal(await page.locator('#prog').evaluate(e=>getComputedStyle(e).transitionDuration),rm?'0s':'0.18s');
   assert.equal(await page.evaluate(()=>motionLog.includes(180)),!rm);
   await w.fill('32');await tap('.next-load [data-dir="1"]');
   assert.equal(await w.inputValue(),'34');
   assert.equal(await page.evaluate(()=>document.querySelector('#app').inert),false);
   assert.equal(await page.evaluate(()=>Number(Store.State.draft.blocks[0].sets[0].weight)),32.5);
   await action('timer-add');await action('rest-size');await shot('compact');
   assert.equal(await w.inputValue(),'34');
   await action('rest-size');assert.equal(await w.inputValue(),'34');
   await action('rest-size');await action('show-list');await shot('list');await action('timer-skip');
   assert.equal(await page.locator('#timer').count(),0);
   await action('show-list');assert.equal(await w.inputValue(),'34');
   await action('finish');await shot('finish');await action('recap-continue');await tap('#ck-skip');
   await tap('#tabbar [data-nav=progress]');await shot('stats');
   assert.equal(await page.locator('.eq-body g.selected').getAttribute('data-muscle'),'Pectoraux');
   assert.equal(await page.locator('.eq-body g.selected').getAttribute('data-sets'),'1');
   assert.equal(await page.locator('.eq-body img').evaluate(el=>getComputedStyle(el).filter),'grayscale(1)');
   await ctx.close();
  }
  console.log('OK · Équilibre, navigation, série, pas décimal, repos, reprise et bilan');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

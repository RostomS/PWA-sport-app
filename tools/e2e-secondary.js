// Serveur local sur le port 8765. Utiliser ENGINE=webkit pour WebKit.
const assert=require('node:assert/strict');
const engine=require('playwright')[process.env.ENGINE || 'chromium'];
(async()=>{
 const browser=await engine.launch();
 try {
  for(const [width,scheme] of [[360,'light'],[390,'dark']]){
   const page=await browser.newPage({viewport:{width,height:width===360?740:844},isMobile:true,hasTouch:true,colorScheme:scheme,serviceWorkers:'block'});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(7500);
   const tap=async sel=>{await page.locator(sel).first().click();await page.waitForTimeout(300)};
   const action=id=>tap('[data-action="'+id+'"]');
   const shot=async n=>{
    await page.waitForTimeout(200);
    const issues=await page.evaluate(()=>{
     const root=document.querySelector('#sheet .sheet')||document.querySelector('#onboard')||document.querySelector('#app');
     const bad=[];
     if(root.scrollWidth>root.clientWidth+2)bad.push('largeur '+root.scrollWidth);
     for(const e of root.querySelectorAll('button,input,select,textarea')){
      const r=e.getBoundingClientRect();
      if(r.width && r.height && (r.left < -2 || r.right>innerWidth+2 || r.width<43.9 || r.height<43.9))bad.push([e.dataset.action||e.id||e.className,r.x,r.width,r.height]);
     }
     return bad;
    });
    if(issues.length)errors.push([n,issues]);
    await page.screenshot({path:(process.argv[2]||'.')+'/extra-'+scheme+'-'+n+'.png'});
   };
   await page.goto(process.env.CHRONO_TEST_URL||'http://localhost:8765/');
   await page.waitForSelector('#onboard');await shot('intro');await action('onb-skip');
   await tap('#tabbar [data-nav=train]');await shot('programme');
   await action('prog-detail');await shot('pourquoi');await tap('.sheet-close');
   await tap('[data-nav=program]');await shot('edition');
   assert.equal(await page.locator('#app h1').count(),1);
   await action('edit-template');await shot('details');
   await action('prog-back');await tap('#app [data-nav=train]');
   await tap('[data-tab=seances]');await shot('seances');
   await tap('[data-tab=exos]');await shot('exos');
   for(const id of ['cableLateralRaise','gluteHamRaise','inclineDbPress','triPushdownRope']){
    await tap('.move-open[data-id="'+id+'"]');await shot(id);
    if(id==='inclineDbPress') {
     assert.equal(await page.locator('.rep-poses img').count(),2);
     await page.locator('.rep-poses img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
    } else if(id==='triPushdownRope')assert.equal(await page.locator('.zoom-stage .ek').count(),2);
    else assert.equal(await page.locator('.zoom-stage .diagram').count(),2);
    await tap('.sheet-close');
   }
   await action('new-exercise');await shot('creation');await tap('.sheet-close');
   await action('all-moves');await shot('catalogue');
   assert.ok(await page.locator('.rep-grid img').first().evaluate(e=>e.offsetHeight>=e.offsetWidth-1));
   await tap('#app [data-nav=more]');await shot('reglages');
   await action('profile-open');await shot('profil');await tap('.sheet-close');
   await tap('#tabbar [data-nav=progress]');await tap('#app [data-nav=volume]');await shot('volume');
   await tap('#tabbar [data-nav=food]');await action('food-add');await shot('aliment');
   await page.fill('#f-q','riz');await page.waitForTimeout(900);await tap('#f-res [data-action=food-pick]');await shot('quantite');
   await page.close();
   if(errors.length){console.log(width,JSON.stringify(errors));process.exitCode=1}
  }
  if(!process.exitCode)console.log('OK · écrans secondaires, illustrations et cibles tactiles');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

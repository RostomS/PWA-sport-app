// Simule une mise à jour avant expiration du cache HTTP de l’hébergeur.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const version = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8').match(/APP_VERSION = '(\d+)'/)[1];
let previous = true;
const server = http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  const mime = {js:'text/javascript',html:'text/html',css:'text/css',json:'application/json',webp:'image/webp',png:'image/png'};
  res.setHeader('Content-Type', mime[file.split('.').pop()] || 'application/octet-stream');
  res.setHeader('Cache-Control', name === '/sw.js' ? 'no-cache' : 'public,max-age=600');
  let body = fs.readFileSync(file);
  if (previous && name === '/sw.js') body = body.toString().replace('chrono-v'+version, 'chrono-v0');
  if (previous && name === '/js/app.js') body = body.toString().replace("APP_VERSION = '"+version+"'", "APP_VERSION = '0'");
  if (previous && name === '/css/equilibre.css') body = body.toString() + '\n:root{--previous:yes}';
  res.end(body);
});

(async () => {
  const browser = await chromium.launch();
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    await page.click('[data-action=onb-skip]');
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state === 'activated');
    assert.equal(await page.evaluate(()=>window.APP_VERSION),'0');
    await page.click('[data-action=start-picker]');
    await page.locator('[data-action=start]').first().click();
    await page.fill('.weight input','30,5');
    await page.evaluate(()=>Store.saveDraft());
    previous = false;
    await page.evaluate(async () => {
      const sw = navigator.serviceWorker;
      const changed = new Promise((resolve,reject) => {
        sw.addEventListener('controllerchange',()=>resolve(),{once:true});
        setTimeout(()=>reject(Error('Activation trop longue')),30000);
      });
      await (await sw.ready).update();
      await changed;
    });
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state === 'activated');
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForSelector('#tabbar button');
    assert.equal(await page.evaluate(()=>window.APP_VERSION),version);
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--previous')),'');
    if (await page.locator('[data-nav=session]').count()) await page.locator('[data-nav=session]').first().click();
    assert.equal(await page.locator('.weight input').inputValue(),'30,5');
    console.log('OK · mise à jour, CSS, reprise hors ligne du brouillon');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});

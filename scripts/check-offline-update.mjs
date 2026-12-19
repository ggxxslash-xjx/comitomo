// Serve consecutive releases from one origin, just like an installed Home Screen app.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {releases} from '../web/releases.js';
import {offlineWorker} from './offline-worker.mjs';

const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const web=new URL('../web/',import.meta.url);
const assets=name=>readFile(new URL(name,web));
const worker=(await assets('sw.js')).toString();
const release=(await assets('releases.js')).toString();
const current=releases[0].version;
const previous=release.replace('version:'+current+',','version:'+(current-1)+',');
const types={js:'text/javascript',html:'text/html',webmanifest:'application/manifest+json',css:'text/css',png:'image/png',svg:'image/svg+xml'};
for (const engine of [webkit,chromium]) {
  let active=previous,stale=false,offline=false;
  const server=createServer(async(req,res)=>{
    if (offline) { res.destroy(); return; }
    const {pathname}=new URL(req.url,'http://localhost');
    if (pathname==='/api/capabilities') {
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({viewer:{id:'local',local:true,paid:false}}));
      return;
    }
    const name=pathname==='/'?'index.html':pathname.slice(1);
    if (!/^[\w.-]+$/.test(name)) { res.writeHead(404).end(); return; }
    try {
      const data=name==='sw.js'?offlineWorker(worker,active):
        name==='releases.js'?(stale?previous:active):await assets(name);
      res.writeHead(200,{'Content-Type':types[name.split('.').pop()],'Cache-Control':'no-cache'}).end(data);
    } catch { res.writeHead(404).end(); }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(12000);
    await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
    await page.addInitScript(()=>{
      sessionStorage.loads=String(Number(sessionStorage.loads || 0)+1);
      navigator.serviceWorker.addEventListener('controllerchange',()=>{window.controllerChanged=true;});
      const schedule=window.setInterval;
      window.setInterval=(fn,ms,...args)=>{
        if(ms===1800000)window.halfHour=fn;
        return schedule(fn,ms,...args);
      };
      if (localStorage.getItem('comike-together-v1')) return;
      const circle={id:'fixture',day:1,name:'Fixture circle',memo:'Local note',hall:'东1',booth:'ア-01a',products:[],priority:'want'};
      localStorage.setItem('comike-together-v1',JSON.stringify({day:1,local:{name:'Test',circles:[circle],activeDays:[1,2,3],
        notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]}}));
    });
    await page.goto('http://127.0.0.1:'+server.address().port+'/?event=C109&lang=en');
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const version=page.locator('.release-link strong');
    const brand=page.locator('.brand');
    assert.equal(await version.innerText(),'v'+(current-1));
    await page.evaluate(async()=>{
      const cache=await caches.open('comike-c108-art');
      await cache.put('/fixture.png',new Response('image'));
      await cache.put('/api/c108-art/fixture',new Response('old example'));
      const oldShell=(await caches.keys()).find(name=>name.startsWith('comike-shell-v'));
      await (await caches.open(oldShell)).put('/c108-samples.js',new Response('export const c108Samples = [{name:"Old fixture"}]; export const c108Artwork = {};',{headers:{'Content-Type':'text/javascript'}}));
    });
    await page.reload();
    await page.locator('#rows').getByText('Fixture circle').first().waitFor();
    // New worker, old release file: reject this installation, keep the working cache.
    active=release;
    stale=true;
    await brand.click();
    await page.locator('#toast').filter({hasText:'Could not update'}).waitFor();
    assert.equal(await version.innerText(),'v'+(current-1));
    assert.ok(await page.evaluate(async()=>!!await caches.match('/api/c108-art/fixture')));
    stale=false;
    await brand.click();
    await version.filter({hasText:'v'+current}).waitFor();
    await page.locator('#rows').getByText('Fixture circle').first().waitFor();
    offline=true;
    await page.reload();
    assert.equal(await version.innerText(),'v'+current);
    await page.locator('#rows').getByText('Fixture circle').first().waitFor();
    const saved=await page.evaluate(async()=>({
      memo:JSON.parse(localStorage.getItem('comike-together-v1')).local.circles[0].memo,
      image:await (await caches.match('/fixture.png')).text(),
      oldArtwork:!!await caches.match('/api/c108-art/fixture'),
      samples:(await import('/c108-samples.js')).c108Samples.length,
      shells:(await caches.keys()).filter(key=>key.startsWith('comike-shell-v')).length
    }));
    assert.deepEqual(saved,{memo:'Local note',image:'image',oldArtwork:false,samples:0,shells:1});
    console.log(engine.name()+': stale rollout, logo retry, offline reload and data retention passed');
    // Run the real half-hour callback on demand and simulate a later release.
    // No logo clicks or user navigations are needed from here on.
    offline=false;
    await page.waitForTimeout(1800);
    const nextRelease=n=>release.replace('version:'+current+',','version:'+n+',');
    const auto=async n=>{
      await version.filter({hasText:'v'+n}).waitFor({timeout:22000});
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    };
    const changed=async(trigger)=>{
      await page.evaluate(trigger);
      await page.waitForFunction(()=>window.controllerChanged,{},{timeout:15000});
    };
    const form=page.locator('#dialog [data-form=circle]');
    await page.locator('#rows .circle-open').first().click();
    await form.locator('[name=memo]').fill('Unsaved draft');
    active=nextRelease(current+1);
    await changed(()=>document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(5700);
    assert.equal(await version.innerText(),'v'+current);
    assert.equal(await form.locator('[name=memo]').inputValue(),'Unsaved draft');
    await form.locator('button[type=submit]').click();
    await auto(current+1);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles[0].memo),'Unsaved draft');
    await page.waitForTimeout(1800);
    active=nextRelease(current+2);
    await page.evaluate(()=>window.halfHour());
    await auto(current+2);
    await page.waitForTimeout(1800);
    active=nextRelease(current+3);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await auto(current+3);
    const previousLoads=await page.evaluate(()=>Number(sessionStorage.loads));
    active=nextRelease(current+4);
    await page.reload();
    await auto(current+4);
    await page.waitForTimeout(5600);
    assert.equal(await page.evaluate(()=>Number(sessionStorage.loads)),previousLoads+2);
    console.log(engine.name()+': automatic foreground, draft deferral, half-hour, reconnect, startup and no reload loop passed');
  } finally {
    await browser.close();
    server.close();
    server.closeAllConnections();
  }
}

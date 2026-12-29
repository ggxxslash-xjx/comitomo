// Isolated site with a real service worker, stored item art and a stalled session check.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {offlineWorker} from './offline-worker.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const asset=name=>readFile(new URL('../web/'+name,import.meta.url));
const worker=offlineWorker(String(await asset('sw.js')),await asset('releases.js'));
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',svg:'image/svg+xml',webmanifest:'application/manifest+json'};
for (const engine of [webkit,chromium]) {
  const viewer={id:'email-fixture',auth:'email',paid:false};
  const errors=[];
  let online=true,wait=false,checks=0,blocked;
  const server=createServer(async(req,res)=>{
    if (!online) return res.destroy();
    const path=new URL(req.url,'http://localhost').pathname;
    if (path==='/api/capabilities') {
      checks++;
      if (wait) { blocked=res;return; }
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({viewer}));return;
    }
    const file=path==='/'?'index.html':path.slice(1);
    if (!/^[\w.-]+$/.test(file)) return res.writeHead(404).end();
    try {
      const data=file==='sw.js'?worker:await asset(file);
      res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'Cache-Control':'no-cache'}).end(data);
    } catch { res.writeHead(404).end(); }
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/?event=C109&lang=en';
  const browser=await engine.launch();
  try {
    const context=await browser.newContext({viewport:{width:375,height:812}});
    context.setDefaultTimeout(10000);
    const open=async()=>{
      const p=await context.newPage();
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(url,{waitUntil:'domcontentloaded'});
      return p;
    };
    const first=await open();
    await first.waitForFunction(()=>!!navigator.serviceWorker.controller && document.querySelector('#app[data-view=workspace]'));
    await first.evaluate(async()=>{
      const key='comike-together-v1:viewer:email-fixture';
      const state=JSON.parse(localStorage[key]);
      state.day=1;
      state.local.circles=[{id:'booth',name:'Test booth',booth:'ア-01a',hall:'东1',priority:'must',day:1,
        products:[{id:'book',name:'Fixture book',price:500,qty:1,bought:0}]}];
      localStorage[key]=JSON.stringify(state);
      const {saveArtwork}=await import('./artwork.js');
      const canvas=document.createElement('canvas');
      const blob=await new Promise(resolve=>canvas.toBlob(resolve));
      await saveArtwork('product','book',blob);
      await saveArtwork('menu','booth',blob);
      for(let i=0;i<4;i++)document.dispatchEvent(new Event('visibilitychange'));
    });
    await first.close();
    assert.equal(checks,1);
    wait=true;
    const check=async p=>{
      await p.locator(".own-gallery img").first().scrollIntoViewIfNeeded({timeout:3000});
      await p.waitForFunction(()=>document.querySelector('.own-gallery img')?.naturalWidth>0,null,{timeout:4000});
      assert.match(await p.locator('#rows').innerText(),/Fixture book/);
      await p.locator('.own-gallery .gallery-image').click({timeout:2000});
      await p.locator('#dialog[open] img').first().waitFor({timeout:2000});
    };
    const slow=await open();await check(slow);
    assert.ok(blocked);
    blocked.writeHead(503).end();
    await slow.waitForTimeout(150);
    assert.equal(await slow.locator('#dialog').isVisible(),true);
    await slow.close();
    online=false;
    const offline=await open();await check(offline);
    await offline.close();
    online=true;wait=false;
    const restored=await open();await check(restored);
    const peer=await open();
    await peer.locator('#rows .gallery-image').waitFor();
    await peer.evaluate(()=>localStorage.setItem('comitomo-gallery-session-change',JSON.stringify({account:null,revision:'logout'})));
    await restored.locator('#app[data-view=locked]').waitFor();
    assert.equal(await restored.locator('#dialog').isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'cold offline reopening, image preview, stalled login, foreground and logout PASS');
  } finally { await browser.close();server.closeAllConnections();server.close(); }
}

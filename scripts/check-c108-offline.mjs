// Drop the entire loopback origin after the service worker has cached the site.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {request} from 'node:https';
import {circles,startReplay} from './replay/server.mjs';
import {act,dlg,field,submit,nav,day,close,importCircles} from './replay/ui.mjs';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
for(const engine of [webkit,chromium]){
  const site=await startReplay(),browser=await engine.launch();
  let offline=false;
  const gateway=createServer((req,res)=>{
    if(offline){res.destroy();return;}
    const headers={...req.headers,'x-replay-identity':'owner'};
    if(headers.origin)headers.origin=site.origin;
    const upstream=request(new URL(req.url,site.origin),{method:req.method,headers,rejectUnauthorized:false},response=>{
      res.writeHead(response.statusCode,response.headers);response.pipe(res);
    });
    upstream.on('error',()=>res.destroy());req.pipe(upstream);
  });
  await new Promise(ok=>gateway.listen(0,'127.0.0.1',ok));
  try{
    const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
    p.setDefaultTimeout(7000);p.on('pageerror',err=>errors.push(err.message));
    await p.addInitScript(()=>Object.defineProperty(navigator,'onLine',{get:()=>!sessionStorage.offline}));
    await p.goto('http://127.0.0.1:'+gateway.address().port+'/?event=C108&lang=en');
    await importCircles(p,circles);await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    offline=true;
    await p.evaluate(()=>{sessionStorage.offline='1';dispatchEvent(new Event('offline'));});
    await p.reload();
    for(const d of [1,2]){
      await nav(p,'circles');await day(p,d);
      assert.equal(await p.locator('#rows .circle-entry').count(),15);
      await nav(p,'route');
      assert.equal(await p.locator('[id^=route-stop-]').count(),15);
      await p.locator('.route-map svg').first().waitFor();
    }
    await nav(p,'circles');await day(p,1);await p.locator('#query').fill('@fixture_04');
    await act(p.locator('#rows'),'circle-open').click();await act(dlg(p),'product','new').click();
    await field(p,'name').fill('見本キーホルダー');await field(p,'price').fill('1300');await submit(p,'product');await close(p);
    await nav(p,'route');await act(p.locator('[id^=route-stop-]').filter({hasText:'見本キーホルダー'}),'buy').click();
    await field(p,'qty').fill('1');await submit(p,'buy');await dlg(p).waitFor({state:'hidden'});
    await p.reload();await nav(p,'ledger');await day(p,1);
    assert.match(await p.locator('.daily-ledger .book-totals').innerText(),/1,300/);
    offline=false;await p.evaluate(()=>{delete sessionStorage.offline;dispatchEvent(new Event('online'));});
    await p.reload();await nav(p,'ledger');assert.match(await p.locator('.daily-ledger .book-totals').innerText(),/1,300/);
    assert.deepEqual(site.writes,[]);assert.deepEqual(errors,[]);
    console.log(engine.name()+': 30 C108 circles and routes available with origin disconnected; private purchase survived two reloads and reconnect.');
  }finally{
    await browser.close();gateway.closeAllConnections();await new Promise(ok=>gateway.close(ok));await site.close();
  }
}

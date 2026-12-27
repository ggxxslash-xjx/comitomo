// Simulate an existing installation upgrading with its own group cache.
import assert from 'node:assert/strict';
import {releases} from '../web/releases.js';
import {nav,act} from './replay/ui.mjs';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+process.env.COMIKE_PORT;
const version=releases[0].version;
const key='comike-together-v1', marker=key+':team-sync:fixture-member';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
    page.setDefaultTimeout(6000);
    const errors=[], unexpected=[];
    let calls=0,fail=false,block;
    page.on('pageerror',err=>errors.push(err.message));
    page.on('dialog',async d=>{ errors.push(d.message()); await d.dismiss(); });
    await page.addInitScript(({key,marker,version})=>{
      // Isolate tab-entry requests from the normal periodic refresh.
      const interval=window.setInterval.bind(window);
      window.setInterval=(fn,ms,...args)=>ms===4000?0:interval(fn,ms,...args);
      if (localStorage.getItem(key)) return;
      const local={name:'Fixture',circles:[],activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
      localStorage.setItem(key,JSON.stringify({local,token:'test-only',memberId:'fixture-member'}));
      localStorage.setItem(marker,String(version-1));
    },{key,marker,version});
    await page.route('**/api/**',async r=>{
      const path=new URL(r.request().url()).pathname;
      if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}});
      if (path!=='/api/team' || r.request().method()!=='GET') { unexpected.push(path);return r.abort(); }
      const n=++calls;
      if (block) await block;
      if (fail) return r.fulfill({status:503,json:{error:'Offline'}});
      const id='fixture-member';
      return r.fulfill({json:{team:{id:'fixture-team',name:'Team '+n,event:'C109'},myId:id,
        members:[{id,role:'member',rev:1,name:'Fixture',activeDays:[1,2,3],circles:[],claims:{},checks:{}}],
        tasks:[],watches:{},payments:[],support:{requests:[],reports:[]},coordination:{meetings:[],queues:[],replies:[]}}});
    });
    const saved=()=>page.evaluate(k=>Number(localStorage.getItem(k)),marker);
    const idle=()=>page.waitForLoadState('networkidle');
    const enter=()=>nav(page,'team');
    const request=action=>Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/team')),action()]);
    const leave=()=>nav(page,'circles');
    await page.goto(origin+'/?event=C109&lang=en');await idle();
    assert.equal(calls,1);assert.equal(await saved(),version-1);
    fail=true;
    await request(enter);
    assert.equal(calls,2);assert.equal(await saved(),version-1);
    await leave();fail=false;
    let release;
    block=new Promise(resolve=>{release=resolve;});
    await nav(page,'team');
    await act(page,'day',2).click();await leave();await nav(page,'team');
    release();block=null;
    await page.waitForFunction(({marker,version})=>Number(localStorage.getItem(marker))===version,{marker,version});
    assert.equal(calls,3);
    assert.match(await page.locator('.team-management').innerText(),/Team 3/);
    await leave();await enter();await act(page,'day',1).click();assert.equal(calls,3);
    await page.reload();await idle();await enter();assert.equal(calls,4,'only the normal startup read');
    await request(()=>act(page,'sync').click());
    await page.locator('.team-management').getByText(/Team 5/).waitFor();assert.equal(calls,5);
    await page.evaluate(({key,marker})=>{
      localStorage.removeItem(marker);
      const state=JSON.parse(localStorage.getItem(key));
      state.pending=state.conflict=true;
      localStorage.setItem(key,JSON.stringify(state));
    },{key,marker});
    await page.reload();await idle();await enter();
    assert.equal(calls,6);assert.equal(await saved(),0);
    assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).conflict,key),true);
    await page.evaluate(key=>{
      const state=JSON.parse(localStorage.getItem(key));
      state.pending=state.conflict=false;
      localStorage.setItem(key,JSON.stringify(state));
    },key);
    await page.goto(origin+'/?event=C109&lang=en&upgrade=1#team');await idle();
    assert.equal(calls,7,'deep link shares the startup refresh');assert.equal(await saved(),version);
    await page.evaluate(marker=>localStorage.removeItem(marker),marker);
    await page.goto(origin+'/?event=C109&lang=en&upgrade=2');await idle();
    assert.equal(calls,8);
    await page.context().setOffline(true);
    await enter();assert.equal(await saved(),0);assert.equal(calls,8);
    await page.context().setOffline(false);
    await page.waitForFunction(({marker,version})=>Number(localStorage.getItem(marker))===version,{marker,version});
    assert.equal(calls,9,'one sync on reconnect');
    assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
    console.log(engine.name(),'upgrade entry, failure retry, overlap, reload, manual sync and conflict protection PASS');
  } finally { await browser.close(); }
}

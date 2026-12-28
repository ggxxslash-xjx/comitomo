// Exercise the bulk button with synthetic transport failures and an actual HTTP limit.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:360,height:800}});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/api/capabilities',r=>r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true,sync:true}}));
    await page.addInitScript(()=>{
      const key='comike-together-v1';
      if (localStorage.getItem(key)) return;
      const later=Date.now()+86400000;
      const circles=['qa_first','qa_second'].map(x=>({id:x,x,name:x,day:2,hall:'東1',booth:'A01',products:[],mediaNextAt:later}));
      const local={circles,name:'QA',activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[],mediaRetryAt:Date.now()+900000,mediaError:'Load failed'};
      localStorage.setItem(key,JSON.stringify({local,token:''}));
    });
    const calls=[];
    let resume;
    const hold=new Promise(resolve=>{resume=resolve;});
    let release;
    const inflight=new Promise(resolve=>{release=resolve;});
    let mode='interrupted';
    const limit=Date.now()+3600000;
    await page.route('**/api/personal/artwork',async route=>{
      const {account,manual,incremental,after}=route.request().postDataJSON();
      assert.equal(manual,true);
      assert.equal(incremental,true);
      if (mode==='quota') assert.equal(after,1797777700000);
      calls.push(account);
      if (mode==='reopen' && calls.length===2) {
        await inflight;
        return route.abort('failed').catch(()=>{});
      }
      if (mode==='partial' && ['qa_3','qa_99'].includes(account)) return route.fulfill(account==='qa_99'?
        {status:400,json:{error:'private response',reviewSource:'https://x.com/qa_99/status/1234567890?secret=private'}}:
        {status:425,json:{error:'private response'}});
      if (mode==='interrupted') {
        if (account==='qa_second') {
          await hold;
          return route.abort('failed');
        }
      }
      if (mode==='server') return route.fulfill({status:500,json:{error:'The service is temporarily unavailable. Try again later.'}});
      if (mode==='quota') return route.fulfill({status:429,json:{error:'This account has reached the site’s daily X allowance.',retryAt:limit}});
      return route.fulfill({json:{account,matchStatus:'noPost',through:1797777700000}});
    });
    await page.goto(base+'/?lang=en');
    const button=page.locator('[data-action=batch-open]');
    const status=page.locator('[data-artwork-progress]');
    await status.filter({hasText:'connection was interrupted'}).waitFor();
    await button.click();
    await button.locator('.batch-current').filter({hasText:'qa_second'}).waitFor();
    assert.equal(await button.getAttribute('aria-busy'),'true');
    assert.equal(await button.locator('.batch-count').textContent(),'Checked 1/2 circles');
    assert.equal(await button.locator('.batch-percent').textContent(),'50%');
    assert.equal(await button.locator('progress').evaluate(p=>p.position),0.5);
    assert.ok(await button.locator('progress').isVisible());
    assert.equal(await status.textContent(),'');
    assert.ok(await button.evaluate(b=>b.scrollWidth<=b.clientWidth));
    await button.evaluate(b=>b.click());
    resume();
    await status.filter({hasText:'connection was interrupted'}).waitFor();
    assert.equal(await button.getAttribute('data-state'),'paused');
    assert.equal(await button.locator('progress').evaluate(p=>p.position),0.5);
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.mediaInterruptedSince);
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local);
    const paused=await state();
    assert.ok(paused.mediaRetryAt>Date.now() && paused.mediaRetryAt<=Date.now()+60000);
    assert.ok(paused.circles.find(c=>c.id==='qa_first').artworkCheckedAt,JSON.stringify(calls));
    assert.ok(!paused.circles.find(c=>c.id==='qa_second').artworkCheckedAt);
    assert.deepEqual(calls,['qa_first','qa_second']);
    mode='healthy';
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(1450);
    assert.equal(calls.length,2);
    await page.reload();
    await status.filter({hasText:'connection was interrupted'}).waitFor();
    await button.click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles.every(c=>c.artworkCheckedAt));
    await button.locator('.batch-current').filter({hasText:'Finished checking'}).waitFor();
    assert.equal(await button.locator('progress').evaluate(p=>p.position),1);
    assert.equal(await button.locator('.batch-percent').textContent(),'100%');
    assert.deepEqual(calls.slice(2),['qa_second']);
    assert.ok(!(await state()).mediaRetryAt);
    mode='quota';
    await button.click();
    await status.filter({hasText:'daily X allowance'}).waitFor();
    await button.click();
    assert.equal((await state()).mediaRetryAt,limit);
    assert.equal(calls.length,4);
    // A server fault must not drain the remaining queue, even after reopening.
    mode='server';
    await page.evaluate(()=>{
      const key='comike-together-v1',data=JSON.parse(localStorage.getItem(key));
      delete data.local.mediaRetryAt;
      delete data.local.mediaError;
      for (const circle of data.local.circles) circle.mediaNextAt=Date.now()+86400000;
      localStorage.setItem(key,JSON.stringify(data));
    });
    await page.reload();
    await button.click();
    await status.filter({hasText:'temporarily unavailable'}).waitFor();
    assert.ok((await state()).mediaRetryAt>Date.now());
    await button.click();
    assert.equal(calls.length,5);
    // Two individual failures among successful checks, including later circles.
    mode='partial';
    calls.length=0;
    await page.evaluate(()=>{
      const key='comike-together-v1',data=JSON.parse(localStorage.getItem(key));
      delete data.local.mediaRetryAt;
      delete data.local.mediaError;
      delete data.local.mediaBatch;
      data.local.circles=Array.from({length:126},(_,i)=>({id:'qa_'+i,x:'qa_'+i,name:'qa_'+i,day:2,hall:'東1',booth:'A01',products:[]}));
      localStorage.setItem(key,JSON.stringify(data));
    });
    await page.reload();
    await button.click();
    const retry=page.locator('[data-action=batch-failed]');
    await retry.waitFor();
    assert.equal(await button.locator('.batch-count').textContent(),'Checked 126/126 circles');
    assert.equal(await button.getAttribute('data-state'),'done');
    assert.equal(await button.getAttribute('aria-busy'),'false');
    assert.equal(await button.locator('.batch-percent').textContent(),'100%');
    assert.equal((await state()).mediaBatch,undefined);
    assert.deepEqual((await state()).mediaFailedIds,['qa_3','qa_99']);
    assert.equal(calls.length,126);
    assert.match(await status.innerText(),/2 failed/);
    assert.match(await status.innerText(),/qa_3/);
    await page.reload();
    await retry.waitFor();
    assert.equal(await button.getAttribute('data-state'),'idle');
    assert.match(await status.innerText(),/qa_99/);
    assert.match(await status.innerText(),/Could not confirm the event/);
    assert.match(await status.innerText(),/being processed/);
    assert.equal(await status.locator('a').getAttribute('href'),'https://x.com/i/web/status/1234567890');
    assert.doesNotMatch(JSON.stringify(await state()),/private response|secret=private/);
    assert.equal(calls.length,126);
    await retry.click();
    await button.locator('.batch-count').filter({hasText:'Checked 2/2 circles'}).waitFor();
    await retry.waitFor();
    assert.deepEqual(calls.slice(126),['qa_3','qa_99']);
    assert.equal((await state()).mediaBatch,undefined);
    // A checkpoint saved before the upgrade does not distinguish unattempted rows.
    await page.evaluate(()=>{
      const key='comike-together-v1',data=JSON.parse(localStorage.getItem(key));
      delete data.local.mediaFailedIds;
      data.local.mediaBatch={total:126,ids:['qa_3','qa_99'],failed:true};
      localStorage.setItem(key,JSON.stringify(data));
    });
    await page.reload();
    await button.locator('#batch-title').filter({hasText:'Resume update'}).waitFor();
    assert.equal(await button.locator('.batch-count').textContent(),'Checked 124/126 circles');
    await button.click();
    await retry.waitFor();
    assert.deepEqual(calls.slice(128),['qa_3','qa_99']);
    assert.equal(await button.getAttribute('data-state'),'done');
    assert.equal(await button.locator('.batch-count').textContent(),'Checked 126/126 circles');
    mode='healthy';
    await retry.click();
    await button.locator('.batch-count').filter({hasText:'Checked 2/2 circles'}).waitFor();
    await button.locator('.batch-current').filter({hasText:'Finished checking'}).waitFor();
    assert.deepEqual(calls.slice(130),['qa_3','qa_99']);
    assert.equal((await state()).mediaBatch,undefined);
    assert.equal((await state()).mediaFailedIds,undefined);
    assert.equal(await retry.count(),0);
    // Leave in the middle of a request. The first completion must survive.
    await page.evaluate(()=>{
      const key='comike-together-v1',data=JSON.parse(localStorage.getItem(key));
      data.local.circles=data.local.circles.slice(0,3);
      localStorage.setItem(key,JSON.stringify(data));
    });
    await page.reload();
    calls.length=0;
    mode='reopen';
    const started=page.waitForRequest(r=>r.url().endsWith('/api/personal/artwork') && r.postDataJSON().account==='qa_1');
    await button.click();
    await started;
    assert.deepEqual((await state()).mediaBatch.ids,['qa_1','qa_2']);
    await page.reload();
    release();
    await button.locator('#batch-title').filter({hasText:'Resume update'}).waitFor();
    assert.equal(await button.locator('.batch-count').textContent(),'Checked 1/3 circles');
    assert.deepEqual(calls,['qa_0','qa_1']);
    mode='healthy';
    await button.click();
    await button.locator('.batch-current').filter({hasText:'Finished checking'}).waitFor();
    assert.deepEqual(calls.slice(2),['qa_1','qa_2']);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': interrupted lookup, legacy pause, 124/126 migration, persistent failed-only retries, 126/126 completion, immediate resume and quota and 500 stop checks passed');
  } finally { await browser.close(); }
}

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
    let mode='interrupted';
    const limit=Date.now()+3600000;
    await page.route('**/api/personal/artwork',async route=>{
      const {account,manual,incremental,after}=route.request().postDataJSON();
      assert.equal(manual,true);
      assert.equal(incremental,true);
      if (mode==='quota') assert.equal(after,1797777700000);
      calls.push(account);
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
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': interrupted lookup, legacy pause, saved progress, immediate resume and quota and 500 stop checks passed');
  } finally { await browser.close(); }
}

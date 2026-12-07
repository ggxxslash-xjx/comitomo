// Run against scripts/dev.mjs. The cases below use local synthetic responses.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({serviceWorkers:'block'});
    const profile={id:'local',local:true,paid:true};
    await page.route('**/api/capabilities',r=>r.fulfill({json:{viewer:profile,x:true,sync:true,xManualDailyLimit:300}}));
    await page.addInitScript(()=>{
      const key='comike-together-v1';
      if (localStorage.getItem(key)) return;
      const circle={id:'qa',name:'テスト',x:'qa_artist',day:2,hall:'東1',booth:'A01',products:[],mediaNextAt:Date.now()+86400000};
      const local={circles:[circle],name:'QA',activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
      localStorage.setItem(key,JSON.stringify({local,token:''}));
    });
    let reply,signal;
    await page.route('**/api/personal/artwork',r=>new Promise(resolve=>{ signal=async payload=>{await r.fulfill(payload);resolve();};reply(); }));
    await page.goto(base+'/?lang=en');
    const bell=page.locator('[data-action=notices]'),dot=bell.locator('.notice-indicator');
    const close=page.locator('#dialog [data-action=close]');
    async function begin() {
      const started=new Promise(resolve=>reply=resolve);
      await page.locator('[data-action=batch-open]').click();
      await started;
    }
    await begin();
    await page.locator('[data-action=changelog]').click();
    await signal({status:402,json:{error:'Live searches are paused because the site has run out of X API credits or usage allowance.',providerIssue:'x-credits',retryAt:Date.now()+900000}});
    await dot.waitFor({state:'attached'});
    assert.ok(await close.isVisible());
    await close.click();
    await begin();
    await signal({json:{account:'qa_artist'},headers:{'X-Comitomo-X-Read':'ok'}});
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.notices.some(n=>n.resolvedAt));
    await dot.waitFor();
    await bell.click();
    await page.getByText(/Live queries resumed/).first().waitFor();
    await close.click();
    await page.reload();
    await bell.waitFor();
    assert.equal(await dot.count(),0);
    await begin();
    await bell.click();
    await signal({status:429,json:{error:'This account has reached the site’s daily X allowance.',retryAt:Date.now()+3600000}});
    await page.locator('[data-quota-notices]').getByText('This account has reached the site’s daily X allowance.').waitFor();
    assert.equal(await page.locator('[data-quota-notices] .update').count(),2);
    console.log(engine.name()+': verified bell updates, recovery history and read state');
  } finally { await browser.close(); }
}

// Synthetic local planner only. Do not call external providers.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/api/**',r=>{
      if(new URL(r.request().url()).pathname!=='/api/capabilities') errors.push('Unexpected API call');
      return r.fulfill({json:{viewer:{id:'local',local:true,paid:false},x:false}});
    });
    await page.addInitScript(()=>{
      const key='comike-together-v1';
      if (localStorage.getItem(key)) return;
      const circles=['A','B','C','D','E'].map((name,i)=>({id:'circle-'+name,name:'Fixture '+name,day:i===4?2:1,
        hall:'东1',booth:'ア-1'+i+'a',priority:'must',products:[{id:'p-'+name,name:'Book '+name,qty:1,kind:'single',price:200,stock:i===3?'sold':'available'}]}));
      localStorage.setItem(key,JSON.stringify({day:1,local:{circles,name:'Test',activeDays:[1,2,3],notices:[],checks:{},
        claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]},token:''}));
    });
    const action=(name,scope=page)=>scope.locator('[data-action="'+name+'"]');
    const navigate=()=>page.locator('[data-action=nav][data-id=route]:visible').click();
    const stops=page.locator('[id^=route-stop-]');
    const names=()=>stops.locator('.stop-title strong').allTextContents();
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local);
    await page.goto(origin+'/?event=C109&lang=en');
    await navigate();
    const before=await names();
    assert.equal(before.length,3);
    const last=before.at(-1);
    await action('stop-options',stops.last()).click();
    await action('route-next').click();
    assert.equal((await names())[0],last);
    await page.reload();
    await navigate();
    assert.equal((await names())[0],last);
    await page.locator('#day-tag-2').click();
    assert.deepEqual(await names(),['Fixture E']);
    assert.equal(await action('route-auto').count(),0);
    await page.locator('#day-tag-1').click();
    assert.equal((await names())[0],last);
    await action('route-auto').click();
    assert.deepEqual(await names(),before);
    await action('visit',stops.first()).click();
    await action('stop-options',stops.last()).click();
    await action('route-later').click();
    assert.equal((await names()).length,1);
    await action('route-auto').click();
    assert.deepEqual(await names(),before.slice(1));
    await action('route-restore').click();
    assert.deepEqual(await names(),before);
    await action('stop-options',stops.last()).click();
    await action('route-later').click();
    assert.deepEqual(await names(),before.slice(0,2));
    await action('outing-export').click();
    await page.locator('.outing-sheet').waitFor();
    const sheet=page.locator('.outing-sheet');
    assert.equal(await sheet.locator('.sheet-index').count(),2);
    assert.ok((await sheet.innerText()).includes('Revisit at'));
    await action('close',page.locator('#dialog')).click();
    await page.evaluate(()=>{
      const key='comike-together-v1',saved=JSON.parse(localStorage.getItem(key));
      saved.local.routeOrder[1].later[0].at=Date.now()-1000;
      localStorage.setItem(key,JSON.stringify(saved));
    });
    await page.reload();
    await navigate();
    assert.ok((await page.locator('[data-revisit-due]').innerText()).includes(last));
    await action('route-next').click();
    assert.equal((await names())[0],last);
    await action('route-restock').click();
    await action('close',page.locator('#dialog')).click();
    assert.equal((await names()).length,3);
    await action('route-restock').click();
    await action('route-restock-confirm').click();
    assert.ok((await names()).includes('Fixture D'));
    for(const width of [320,390,768]) {
      await page.setViewportSize({width,height:844});
      assert.ok(await page.locator('.route-checklist').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    const state=await saved();
    assert.ok(state.circles.every(c=>c.priority==='must' && c.products[0].qty===1));
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'temporary order, date isolation, skip, revisit, day sheet, restock PASS');
  } finally { await browser.close(); }
}

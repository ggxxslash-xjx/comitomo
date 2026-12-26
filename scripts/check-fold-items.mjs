// Per-circle disclosure must not change a purchase or another circle's visibility.
import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+process.env.COMIKE_PORT;
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const context=await browser.newContext({serviceWorkers:'block',viewport:{width:320,height:800}});
    context.setDefaultTimeout(5000);
    const page=await context.newPage();
    const errors=[];
    context.on('weberror',e=>errors.push(e.error().message));
    await page.addInitScript(()=>{
      if (localStorage.getItem('comike-together-v1')) return;
      const circles=['Winter Garden','Summer Garden','Empty'].map((name,i)=>({
        id:'c'+i,name,day:2,hall:'东1',booth:'ア-0'+(i+1)+'a',priority:'want',
        products:i===2?[]:[{id:'p'+i,name:'長い名前の頒布物サンプル',kind:'single',price:1000,qty:1,bought:0}]}));
      const local={name:'QA',circles,activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
      localStorage.setItem('comike-together-v1',JSON.stringify({local,token:''}));
    });
    await context.route('**/api/**',r=>{
      const path=new URL(r.request().url()).pathname;
      if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true}}});
      errors.push(path);return r.abort();
    });
    await page.goto(origin+'/?event=C109&lang=zh');
    const toggle=page.locator('#rows .items-toggle[data-id=c0]');
    const gallery=page.locator('#items-c0');
    await gallery.waitFor();
    assert.equal(await page.locator('#rows .items-toggle').count(),2);
    const layout=await gallery.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return [rect.left>el.closest('.circle-entry').querySelector('.circle-title').getBoundingClientRect().left,
        rect.right<=innerWidth,el.scrollWidth<=el.clientWidth];
    });
    assert.deepEqual(layout,[true,true,true]);
    const planner=()=>page.evaluate(()=>localStorage.getItem('comike-together-v1'));
    const before=await planner();
    await toggle.click();
    assert.equal(await planner(),before);
    await page.reload();
    await toggle.waitFor();
    assert.equal(await gallery.isVisible(),false);
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    assert.equal(await toggle.innerText(),'展开商品');
    await page.locator('#items-c1 [data-delta="1"]').click();
    assert.match(await page.locator('[data-plan-count=c1]').innerText(),/× 2/);
    await page.locator('[data-action=circle-sort][data-id=name]').click();
    assert.equal(await gallery.isVisible(),false);
    assert.match(await page.locator('[data-plan-count=c0]').innerText(),/× 1/);
    await page.locator('#day-tag-1').click();
    await toggle.waitFor({state:'detached'});
    await page.locator('#day-tag-2').click();
    await toggle.waitFor();
    assert.equal(await gallery.isVisible(),false);
    await page.locator('#rows .items-toggle[data-id=c1]').click();
    await page.reload();
    await toggle.waitFor();
    assert.equal(await gallery.isVisible(),false);
    assert.equal(await page.locator('#items-c1').isVisible(),false);
    await toggle.focus();
    await page.keyboard.press('Enter');
    assert.equal(await gallery.isVisible(),true);
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert.equal(await toggle.innerText(),'收起商品');
    assert.equal(await gallery.locator('input[type=number]').inputValue(),'1');
    const url=page.url();
    await page.close();
    const reopened=await context.newPage();
    await reopened.goto(url);
    await reopened.locator('#items-c0').waitFor();
    assert.equal(await reopened.locator('#rows .items-toggle[data-id=c1]').getAttribute('aria-expanded'),'false');
    assert.equal(await reopened.locator('#items-c1').isVisible(),false);
    assert.match(await reopened.locator('[data-plan-count=c1]').innerText(),/× 2/);
    const other=await context.newPage();
    await other.goto(url);
    await other.locator('#items-c0').waitFor();
    await other.locator('.items-toggle[data-id=c0]').click();
    await reopened.locator('#items-c0').waitFor({state:'hidden'});
    await reopened.evaluate(()=>{
      document.querySelector('#items-c0').hidden=false;
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    assert.equal(await reopened.locator('#items-c0').isVisible(),false);
    await other.locator('.items-toggle[data-id=c0]').click();
    await reopened.locator('#items-c0').waitFor();
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'reopen, reload, date changes, independent item toggles, keyboard, quantities, sorting and narrow layout PASS');
  } finally { await browser.close(); }
}

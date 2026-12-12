// Tap viewport coordinates on a scrolled list and a long form, as on a phone.
import assert from 'node:assert/strict';
const {chromium,webkit,devices}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    for (const standalone of [true,false]) {
      const page=await browser.newPage({...devices['iPhone 13'],serviceWorkers:'block'});
      await page.route('**/api/**',r=>r.fulfill({json:new URL(r.request().url()).pathname==='/api/capabilities'?
        {viewer:{id:'local',local:true,paid:false},x:false}:{}}));
      await page.addInitScript(installed=>{
        Object.defineProperty(navigator,'standalone',{value:installed});
        const circles=Array.from({length:16},(_,i)=>({id:'fixture-'+i,name:'Fixture '+i,artist:'Test',day:2,
          hall:'东1',booth:'ア-01a',products:[],priority:i===0?'high':'want'}));
        localStorage.setItem('comike-together-v1',JSON.stringify({local:{circles,name:'Test',activeDays:[1,2,3],
          notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]},token:''}));
      },standalone);
      await page.goto(origin+'/?event=C109&lang=en');
      const rows=page.locator('#rows .circle-row');
      await rows.first().waitFor();
      if (standalone) await page.evaluate(()=>{
        const style=document.documentElement.style;
        style.setProperty('--edge-top','54px');
        style.setProperty('--edge-bottom','24px');
      });
      // Deliberately tap screen positions, without locator.click's scrolling or retries.
      const tap=async target=>{
        const b=await target.boundingBox();
        assert.ok(b);
        assert.ok(await target.evaluate(el=>{
          const rect=el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
        }),'the painted control receives the tap');
        await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
      };
      await rows.first().evaluate(el=>el.scrollIntoView({block:'center'}));
      for (const index of [0,1,0]) {
        const row=rows.nth(index),name=await row.locator('b').textContent();
        await tap(index===0?row.locator('b'):row.locator('.place'));
        const dialog=page.locator('#dialog[open]');
        await dialog.waitFor();
        assert.equal(await dialog.locator('h2').first().textContent(),name);
        if (index===1) {
          await tap(dialog.locator('[data-action=circle-media]'));
          await dialog.locator('[data-form=circle-media]').waitFor();
          assert.ok((await dialog.locator('h2').first().textContent()).startsWith(name+' · '));
        }
        const close=dialog.locator('[data-action=close]').first();
        if (standalone && index===0) {
          const before=await close.boundingBox();
          const scroll=await dialog.locator('.dialog-body').evaluate(el=>{
            el.scrollTop=el.scrollHeight;
            return el.scrollTop;
          });
          assert.ok(scroll>0,'long form scrolls independently');
          assert.deepEqual(await close.boundingBox(),before);
        }
        await tap(close);
        await dialog.waitFor({state:'hidden',timeout:3000});
      }
      await tap(page.locator('.mobile-nav [data-id=ledger]'));
      await page.locator('.mobile-nav [data-id=ledger].active').waitFor();
      await tap(page.locator('.brand'));
      await page.locator('.mobile-nav [data-id=circles].active').waitFor();
      await tap(page.locator('.release-link'));
      await page.locator('#dialog[open] .release-history').waitFor();
      await tap(page.locator('#dialog [data-action=close]'));
      await page.locator('#dialog[open]').waitFor({state:'hidden'});
      await page.close();
    }
    console.log(engine.name()+': coordinate taps on neighboring rows, booth cells and dialog close passed');
  } finally { await browser.close(); }
}

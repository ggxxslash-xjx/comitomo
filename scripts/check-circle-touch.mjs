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
          hall:'东1',booth:'ア-01a',x:'fixture_user',boothSource:'https://x.com/fixture_user/status/1234567890',
          products:[],priority:i===0?'high':'want'}));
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
      // A priority change should reveal Save even on a short phone viewport.
      await rows.first().evaluate(el=>el.scrollIntoView({block:'center'}));
      await tap(rows.first().locator('b'));
      const editor=page.locator('#dialog[open] [data-form=circle]');
      const save=editor.locator('[type=submit]'),memo=editor.locator('textarea[name=memo]');
      await editor.waitFor();
      const name=await editor.locator('[name=name]').inputValue();
      const x=editor.locator('[name=x]'), profile=editor.locator('.circle-account a');
      assert.equal(await profile.getAttribute('href'),'https://x.com/fixture_user');
      assert.equal(await profile.getAttribute('target'),'_blank');
      assert.equal(await profile.getAttribute('rel'),'noopener noreferrer');
      for (const invalid of ['', 'https://invalid.example/name', 'fixture_user@invalid', 'f/other', '@abcdefghijklmnop']) {
        await x.fill(invalid);
        assert.equal(await profile.isVisible(),false);
        assert.equal(await profile.getAttribute('href'),null);
      }
      await x.fill('https://twitter.com/TEST_02?lang=ja');
      assert.equal(await profile.getAttribute('href'),'https://x.com/test_02');
      await x.fill('@fixture_user');
      assert.ok(await profile.isVisible());
      assert.equal(await profile.getAttribute('href'),'https://x.com/fixture_user');
      assert.equal(await memo.getAttribute('rows'),'1');
      assert.ok((await memo.boundingBox()).height<50);
      const priority=editor.locator('[name=priority]');
      await priority.selectOption('optional');
      assert.ok(await save.evaluate(el=>{
        const b=el.getBoundingClientRect(), box=el.closest('dialog').getBoundingClientRect();
        return b.bottom<=Math.min(box.bottom,innerHeight) && b.right<=box.right && b.left>=box.left;
      }),'the entire Save button is visible after changing priority');
      assert.equal(await editor.locator('.product-list').count(),0);
      assert.ok(await priority.evaluate(el=>el.getBoundingClientRect().top>=
        document.querySelector('#dialog .dialog-head').getBoundingClientRect().bottom),'the selected priority remains visible');
      await tap(save);
      await editor.waitFor({state:'hidden'});
      const saved=()=>page.evaluate(n=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles.find(c=>c.name===n),name);
      assert.equal((await saved()).priority,'optional');
      await rows.getByText(name,{exact:true}).click();
      assert.equal(await priority.inputValue(),'optional');
      await page.setViewportSize({width:844,height:390});
      const note='First line\nSecond line\n'+'A'.repeat(500);
      await memo.fill(note);
      assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'notes wrap within the form');
      await save.scrollIntoViewIfNeeded();
      await tap(save);
      await editor.waitFor({state:'hidden'});
      assert.equal((await saved()).memo,note);
      await page.close();
    }
    console.log(engine.name()+': coordinate taps, priority save and multiline notes passed');
  } finally { await browser.close(); }
}

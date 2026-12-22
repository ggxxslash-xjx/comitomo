// Synthetic local upload. No provider calls, X lookups or saved credentials.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium,webkit,devices}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const image=await readFile(new URL('../web/hinata-64.png',import.meta.url));
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    for (const [ai,scan] of [[true,true],[true,false],[false,false]]) {
      const page=await browser.newPage({...devices['iPhone 13'],serviceWorkers:'block'});
      page.setDefaultTimeout(6000);
      const errors=[],calls=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/api/**',r=>{
        const path=new URL(r.request().url()).pathname;
        if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:ai},ai,x:false}});
        if (path!=='/api/personal/menu-image') {errors.push(path);return r.abort();}
        calls.push(r.request().postDataJSON());
        return r.fulfill({json:{name:'雨と架空',artist:'見本',day:1,hall:'東1',booth:'ア-14a',handle:'rain_sample',
          items:[{name:'架空本',kind:'single',price:500,box:[0,0,500,500]},{name:'雲',price:null,box:[]}]}});
      });
      await page.goto(origin+'/?event=C109&lang=zh');
      const dialog=page.locator('#dialog[open]');
      const pair=page.locator('.edition-circle-tools .circle-imports');
      const left=await pair.locator('[data-action=x-discover]').boundingBox();
      const right=await pair.locator('[data-action=menu-image]').boundingBox();
      assert.ok(Math.abs(left.y-right.y)<1 && left.x+left.width<=right.x && right.x+right.width<=page.viewportSize().width);
      await pair.locator('[data-action=menu-image]').tap();
      await dialog.locator('[name=image]').setInputFiles({name:'sample.png',mimeType:'image/png',buffer:image});
      const submit=dialog.locator('[type=submit].primary');
      assert.equal(await dialog.locator('[type=checkbox]').count(),0);
      assert.equal(calls.length,0);
      if (ai && !scan) await dialog.locator('[name=manual]').tap();
      else await submit.tap();
      await dialog.locator('[data-form=menu-review]').waitFor();
      assert.equal(calls.length,scan?1:0);
      const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1'))?.local.circles || []);
      assert.equal((await saved()).length,0);
      if (scan) {
        assert.deepEqual(Object.keys(calls[0]).sort(),['action','event','image']);
        assert.equal(calls[0].action,'scan');
        assert.match(calls[0].image,/^data:image\/jpeg;base64,/);
        assert.equal(await dialog.locator('[name=x]').inputValue(),'@rain_sample');
        assert.equal(await dialog.locator('[name=items]').inputValue(),'架空本 500円\n雲');
        assert.equal(await dialog.locator('[data-crops] img').count(),1);
      }
      await dialog.locator('[name=name]').fill('架空書店');
      await dialog.locator('[name=items]').fill('架空本 500円\n雲 300円');
      await submit.tap();
      await dialog.waitFor({state:'hidden'});
      const [circle]=await saved();
      assert.equal(circle.name,'架空書店');
      assert.equal(circle.shared,false);
      assert.equal(circle.localMenuCount,1);
      assert.deepEqual(circle.products.map(p=>[p.price,p.qty]),[[500,0],[300,0]]);
      assert.equal(calls.length,scan?1:0);
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log(engine.name()+': menu upload, review, local save and offline entry passed');
  } finally { await browser.close(); }
}

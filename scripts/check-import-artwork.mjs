// Import actions are explicit, one-shot and local to the active planner.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const image=await readFile(new URL('../web/hinata-64.png',import.meta.url));
const origin='http://127.0.0.1:'+process.env.COMIKE_PORT;
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
    page.setDefaultTimeout(6500);
    const calls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://pbs.twimg.com/**',r=>r.fulfill({body:image,contentType:'image/png'}));
    await page.route('**/api/**',async r=>{
      const path=new URL(r.request().url()).pathname;
      if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}});
      if (path==='/api/personal/placement') return r.fulfill({json:{status:'found',placement:{day:1,hall:'东1',booth:'ア-14a'},source:'https://x.com/qa_winter'}});
      if (path!=='/api/personal/artwork') { errors.push(path); return r.abort(); }
      const q=r.request().postDataJSON();
      calls.push(q);
      if (!q.account) return r.fulfill({json:{unresolved:true}});
      const initial=calls.length===1;
      return r.fulfill({json:{account:q.account,through:1797777700000,recentCover:initial,
        coverSource:'https://x.com/i/web/status/'+(initial?'91111':'92222'),
        cover:{url:'https://pbs.twimg.com/media/'+(initial?'temp':'cut')+'.png'}}});
    });
    const submit=name=>page.locator('[data-form='+name+'] [type=submit]').click();
    const click=name=>page.locator('.edition-circle-tools [data-action='+name+']').click();
    await page.goto(origin+'/?event=C109&lang=en');
    await click('x-discover');
    await page.locator('dialog [name=account]').fill('@qa_winter');
    await submit('x-discover');
    await page.locator('[data-form=x-discover-confirm]').waitFor();
    assert.equal(calls.length,0);
    await submit('x-discover-confirm');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles[0].recentCover);
    await page.locator('#rows .cover-tile img').first().waitFor();
    assert.equal(calls.length,1);
    assert.ok(calls[0].cover && calls[0].menu && calls[0].recentCover && calls[0].incremental);
    await click('import');
    await page.locator('dialog [name=file]').setInputFiles({name:'favorites.csv',mimeType:'text/csv',
      buffer:Buffer.from('2日目 東2 ア-49a 風の庭\n3日目 西2 さ-31a 虹の庭')});
    await submit('catalog');
    assert.match(await page.locator('[data-form=catalog-confirm]').innerText(),/all circles/);
    assert.equal(calls.length,1);
    await submit('catalog-confirm');
    await page.waitForFunction(()=>{
      const rows=JSON.parse(localStorage.getItem('comike-together-v1')).local.circles;
      return rows.length===3 && rows.every(c=>c.artworkCheckedAt) && !rows[0].recentCover && rows[0].personalCover?.url.includes('cut');
    });
    assert.equal(calls.length,4);
    assert.equal(calls.filter(q=>q.account==='qa_winter').at(-1).after,1797777700000);
    assert.ok(calls.every(q=>q.manual && q.menu && !q.memo && !q.day && !q.booth));
    await page.reload();
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(650);
    assert.equal(calls.length,4);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'single X import, all-day CSV, temporary cover upgrade and reload PASS');
  } finally { await browser.close(); }
}

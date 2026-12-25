// Verify per-day import, duplicate handling and account corrections with no provider access.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const image=await readFile(new URL('../web/hinata-64.png',import.meta.url));
const placements=[1,3].map(day=>({placement:{day,hall:day===1?'东1':'西',booth:day===1?'ア-14a':'め-57ab'},
  source:'https://x.com/i/web/status/10000'+day,circleName:'架空の庭'}));
const key='comike-together-v1';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    page.setDefaultTimeout(7000);
    const errors=[],queries=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://pbs.twimg.com/**',r=>r.fulfill({body:image,contentType:'image/png'}));
    await page.route('**/api/**',r=>{
      const path=new URL(r.request().url()).pathname;
      if(path==='/api/capabilities')return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true,ai:true}});
      if(path==='/api/personal/placement' && r.request().postDataJSON().account==='qa_compact') {
        const pairs=[{day:2,booth:'A-31ab'},{day:3,booth:'W-46ab'}];
        return r.fulfill({json:{status:'multiple',artist:'雲の標本',placements:pairs.map(placement=>({placement,source:'https://x.com/qa_compact'}))}});
      }
      if(path==='/api/personal/placement')return r.fulfill({json:{status:'multiple',artist:'空色',placements}});
      if(path!=='/api/personal/artwork'){errors.push(path);return r.abort();}
      const query=r.request().postDataJSON();
      queries.push(query);
      if (query.account==='qa_garden') {
        if (!query.refreshCircle && !query.retryMenu) return r.fulfill({json:{account:query.account,matchStatus:'noPost'}});
        const last=!!query.retryMenu;
        const {placement,source}=placements[last?1:0];
        return r.fulfill({json:{account:query.account,artist:'空色',placement,placementSource:source,source,menuDay:placement.day,
          placements,menuArt:{url:'https://pbs.twimg.com/media/day'+placement.day+'.png'},
          items:[{name:'限定本'+placement.day,kind:'single',price:200}],
          otherMenus:last?[]:[{day:3,source:placements[1].source,menuPlacement:placements[1].placement,
            menuArt:{url:'https://pbs.twimg.com/media/day3.png'}}]}});
      }
      const wrong=query.account==='qa_wrong';
      const entry=placements[wrong?0:1];
      return r.fulfill({json:{account:wrong?'qa_wrong':'qa_garden',artist:wrong?'山吹':'空色',circleName:wrong?'別の庭':'架空の庭',
        placement:entry.placement,placementSource:entry.source,source:entry.source,menuDay:entry.placement.day,
        menuArt:{url:'https://pbs.twimg.com/media/item'+entry.placement.day+'.png'},
        items:[{name:wrong?'別の本':'架空本'+entry.placement.day,price:500,kind:'single'}]}});
    });
    const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).local.circles,key);
    const go=()=>page.goto(origin+'/?event=C109&lang=en');
    await go();
    for (let i=0;i<2;i++) {
      await page.locator('.edition-circle-tools [data-action=x-discover]').click();
      await page.locator('[name=account]').fill('@QA_Compact');
      await page.locator('[data-form=x-discover] [type=submit]').click();
      const review=page.locator('[data-form=x-discover-confirm]');
      assert.equal(await review.locator('[name=hall]').inputValue(),'东7');
      assert.equal(await review.locator('[name=also-3]').isChecked(),true);
      await review.locator('[type=submit]').click();
      await page.locator('#dialog').waitFor({state:'hidden'});
      assert.deepEqual((await saved()).map(c=>[c.day,c.hall,c.booth]),[[2,'东7','A-31ab'],[3,'东7','W-46ab']]);
    }
    await page.addInitScript(key=>{
      if (sessionStorage.getItem('resetOnce')) return;
      sessionStorage.setItem('resetOnce','yes');
      localStorage.removeItem(key);
    },key);
    await go();
    for(let i=0;i<2;i++){
      await page.locator('.edition-circle-tools [data-action=x-discover]').click();
      await page.locator('[name=account]').fill('@qa_garden');
      await page.locator('[data-form=x-discover] [type=submit]').click();
      const preview=page.locator('[data-form=x-discover-confirm]');
      assert.equal(await preview.locator('[name=also-3]').isChecked(),true);
      await preview.locator('[type=submit]').click();
      await page.locator('#dialog').waitFor({state:'hidden'});
      assert.deepEqual((await saved()).map(c=>[c.day,c.booth]),[[1,'ア-14a'],[3,'め-57ab']]);
    }
    await page.addInitScript(key=>{
      if (sessionStorage.getItem('prepared')) return;
      sessionStorage.setItem('prepared','yes');
      const state=JSON.parse(localStorage.getItem(key));
      const c=state.local.circles[1];
      Object.assign(c,{booth:'め-57a',x:'qa_wrong',products:[{name:'既刊',id:'item',qty:2,price:300,kind:'single'}],memo:'private'});
      for(const row of state.local.circles)row.mediaNextAt=Date.now()+86400000;
      state.local.circles=[c];
      state.day=3;
      localStorage.setItem(key,JSON.stringify(state));
    },key);
    await page.reload();
    await page.locator('#rows .circle-refresh[data-id="'+(await saved())[0].id+'"]').evaluate(el=>el.click());
    const apply=page.locator('#dialog [data-action=use-circle-update]');
    await apply.waitFor();
    assert.equal(await apply.innerText(),'Use account and import');
    assert.equal((await saved())[0].x,'qa_wrong');
    await apply.click();
    await page.locator('#dialog').waitFor({state:'hidden'});
    const [after]=await saved();
    assert.deepEqual([after.x,after.day,after.booth,after.memo],['qa_garden',3,'め-57a','private']);
    assert.deepEqual(after.products.map(p=>[p.name,p.qty]),[['既刊',2],['架空本3',0]]);
    assert.equal(after.menuSource,placements[1].source);
    await page.locator('.circle-refresh').first().evaluate(el=>el.click());
    await page.locator('#dialog .batch-results p').first().waitFor();
    assert.ok(queries.some(q=>q.retryMenu && q.source===placements[1].source));
    const [refreshed]=await saved();
    assert.ok(refreshed.products.some(p=>p.name==='限定本3'));
    assert.ok(!refreshed.products.some(p=>p.name==='限定本1'));
    assert.ok(queries.some(q=>q.circleName==='架空の庭' && !q.account));
    assert.ok(queries.every(q=>!('day' in q || 'booth' in q || 'memo' in q)));
    assert.deepEqual(errors,[]);
    console.log(engine.name(), 'multiple dates, deduplication and account correction PASS');
  } finally { await browser.close(); }
}

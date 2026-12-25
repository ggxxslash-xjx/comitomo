// Use fake accounts and delayed responses to exercise saved v85 data and edits during lookup.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const key='comike-together-v1';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const calls=[],errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(key=>{
      if (localStorage.getItem(key)) return;
      const base={day:2,hall:'东1',booth:'ア-01a',products:[],artworkMatch:'unresolved',artworkCheckedAt:100,mediaNextAt:Date.now()+86400000};
      const circles=[{...base,id:'old',name:'Fixture Old',x:'qa_saved'},
        {...base,id:'edit',name:'Fixture Edit',x:'',mediaNextAt:0},
        {...base,id:'unknown',name:'Fixture Unknown',x:''}];
      const local={circles,name:'QA',activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
      localStorage.setItem(key,JSON.stringify({local,token:''}));
    },key);
    let finishName;
    const nameReleased=new Promise(resolve=>{finishName=resolve;});
    await page.route('**/api/**',async r=>{
      const path=new URL(r.request().url()).pathname;
      if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}});
      if (path!=='/api/personal/artwork') return r.fulfill({json:{}});
      const query=r.request().postDataJSON(); calls.push(query);
      if (query.circleName==='Fixture Unknown') return r.fulfill({json:{unresolved:true}});
      if (query.circleName==='Fixture Edit') {
        await nameReleased;
        return r.fulfill({json:{unresolved:true}});
      }
      return r.fulfill({json:{account:query.account,matchStatus:'noPost'}});
    });
    await page.goto(origin+'/?event=C109&lang=en');
    const bulk=page.locator('[data-action=batch-open]');
    await page.waitForTimeout(600);
    assert.equal(calls.length,0);
    await Promise.all([
      page.waitForRequest(r=>r.url().endsWith('/api/personal/artwork') && r.postDataJSON().circleName==='Fixture Edit'),
      bulk.click(),
    ]);
    await page.locator('#rows [data-action=circle-open][data-id=edit]').click();
    const form=page.locator('dialog [data-form=circle]');
    await form.locator('[name=x]').fill('@QA_Edited');
    await form.locator('[type=submit]').click();
    await page.waitForFunction(key=>{
      const c=JSON.parse(localStorage.getItem(key)).local.circles.find(c=>c.id==='edit');
      return c.x==='qa_edited' && !c.artworkMatch && !c.mediaNextAt;
    },key);
    const count=calls.length;
    finishName();
    await page.waitForTimeout(750);
    assert.equal(calls.length,count);
    await bulk.click();
    await page.waitForFunction(key=>{
      const circles=JSON.parse(localStorage.getItem(key)).local.circles;
      return circles.find(c=>c.id==='unknown').artworkCheckedAt>100 && circles.find(c=>c.id==='unknown').artworkMatch==='unresolved' && ['edit','old'].every(id=>circles.find(c=>c.id===id).artworkMatch==='noPost');
    },key);
    assert.deepEqual([...new Set(calls.map(q=>q.account || q.circleName))].sort(),['Fixture Edit','Fixture Unknown','qa_edited','qa_saved']);
    await page.reload();
    for (const [id,note] of [['edit','No matching announcement'],['old','No matching announcement'],['unknown','Could not identify an X account from the circle name']]) {
      await page.locator('#rows [data-action=circle-open][data-id='+id+']').click();
      await page.locator('dialog [data-action=circle-media]').click();
      await page.locator('dialog[open]').getByText(note,{exact:false}).waitFor();
      await page.locator('dialog[open] [data-action=close]').click();
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': saved handles, migration, stale response and artwork status verified');
  } finally { await browser.close(); }
}

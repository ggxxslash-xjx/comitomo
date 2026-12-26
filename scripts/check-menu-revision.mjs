// Local synthetic albums only. Never send the manual list to the lookup service.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+process.env.COMIKE_PORT;
const png=await readFile(new URL('../web/hinata-512.png',import.meta.url));
const key='comike-together-v1';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:375,height:812},serviceWorkers:'block'});
    page.setDefaultTimeout(5500);
    const calls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(key=>{
      if (localStorage.getItem(key)) return;
      const url='https://pbs.twimg.com/media/old',source='https://x.com/i/web/status/22222';
      const products=['Snow','Sky','Lake','Moon','Star'].map((name,i)=>({name,id:'p'+i,kind:'single',source,
        price:500,memo:'private',qty:2,shared:true,art:{url,box:[0,0,300,300]},bought:i===1?1:0,paid:i===1?500:null}));
      const circles=[{id:'one',name:'Test Garden',x:'qa_sky',shared:true,day:1,hall:'东1',booth:'ア-01a',
        menuSource:source,menuAnalyzedPost:source,menuArt:{url},products}];
      const local={circles,name:'QA',activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
      localStorage.setItem(key,JSON.stringify({local,token:'qa-team',memberId:'self',day:1}));
    },key);
    const url='https://pbs.twimg.com/media/new',source='https://x.com/i/web/status/44444';
    let fail=false;
    await page.route('https://pbs.twimg.com/**',r=>fail && r.request().url().includes('newB')?
      r.fulfill({status:404}):r.fulfill({body:png,contentType:'image/png'}));
    await page.route('**/api/**',async r=>{
      const path=new URL(r.request().url()).pathname;
      if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}});
      if (path!=='/api/personal/artwork') return r.fulfill({status:503,json:{}});
      const query=r.request().postDataJSON(); calls.push(query);
      const items=['Sky','Snow','Star','Rain','Moon','Moon','Skip'].map((name,i)=>({name,price:900,kind:'single',
        art:{url:i===1?url+'B':url,box:[i*120,0,125,500]}}));
      const cases=[{menuDay:2},{account:'qa_other'},{items:[],analysisIssue:'timeout'},{},{source:source.replace('44444','33333')},{unchanged:true,items:[]}];
      return r.fulfill({json:{account:query.account,source,menuDay:1,items,menuArt:{url,pages:[url+'B']},...cases[calls.length-1]}});
    });
    const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).local.circles[0],key);
    await page.goto(origin+'/?event=C109&lang=en');
    const bulk=page.locator('.batch-update');
    await bulk.waitFor();
    const before=await saved();
    const update=async()=>{
      const n=calls.length;
      await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/personal/artwork')),bulk.click()]);
      await page.waitForFunction(()=>document.querySelector('.batch-update')?.getAttribute('aria-busy')==='false');
      assert.equal(calls.length,n+1);
    };
    for (let i=0;i<3;i++) { await update(); assert.equal((await saved()).menuRevision,undefined); }
    await update();
    assert.equal((await saved()).menuRevision.source,source);
    await page.reload();
    await page.locator('#rows [data-action=menu-revision]').waitFor();
    await update(); await update();
    assert.equal(calls.at(-1).knownSource,source);
    assert.ok(!JSON.stringify(calls).includes('private'));
    assert.deepEqual((await saved()).products,before.products);
    assert.equal((await saved()).menuSource,before.menuSource);
    await page.locator('#rows [data-action=menu-revision]').click();
    const form=page.locator('[data-form=menu-revision]');
    await form.waitFor();
    assert.match(await form.innerText(),/Lake/);
    assert.equal(await form.locator('[name=price0],[name=item4],[name=item5]').count(),0);
    assert.equal(await form.locator('[name=price1]').isChecked(),false);
    await form.locator('[name=price1]').check();
    await form.locator('[name=item2]').uncheck();
    await form.locator('[name=item6]').uncheck();
    fail=true;
    await form.locator('[type=submit]').click();
    await form.locator('.form-error').waitFor();
    assert.deepEqual((await saved()).products,before.products);
    assert.equal((await saved()).menuSource,before.menuSource);
    fail=false;
    await form.locator('[type=submit]').click();
    await form.waitFor({state:'hidden'});
    await page.reload();await bulk.waitFor();
    const after=await saved();
    assert.equal(after.menuRevision,undefined);
    assert.equal(after.menuSource,source);
    assert.deepEqual(after.menuArt,{url,pages:[url+'B']});
    assert.equal(after.products.length,6);
    const [snow,sky,lake,moon,star,rain]=after.products;
    assert.deepEqual([snow.id,snow.price,snow.qty,snow.memo,snow.art.url,snow.shared],['p0',900,2,'private',url+'B',true]);
    assert.deepEqual([sky.price,sky.paid,sky.bought,sky.art.url],[500,500,1,url]);
    assert.deepEqual([lake,moon,star],before.products.slice(2));
    assert.deepEqual([rain.name,rain.qty,rain.shared],['Rain',0,false]);
    await update();
    assert.equal(calls.length,7);
    assert.deepEqual((await saved()).products,after.products);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': revised menu review, duplicate, day, account, rollback, shared items and receipts passed');
  } finally { await browser.close(); }
}

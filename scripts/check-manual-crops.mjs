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
      const item={qty:2,price:700,kind:'single',stock:'unknown',memo:'my private text'};
      const base={day:1,hall:'东1',booth:'ア-01a',menuAnalyzedPost:'https://x.com/i/web/status/33333',
        artworkSync:{account:'qa_sky',event:'C109',through:22222,menu:true,cover:true,profile:true}};
      const circles=[
        {...base,id:'one',name:'Test Sky',x:'qa_sky',products:[
          {...item,id:'p1',name:'Snow Fall',bought:1,paid:700},
          {...item,id:'p2',name:'short',qty:3,price:null},
          {...item,id:'p3',name:'Twin'},{...item,id:'p4',name:'Twin'},
          {...item,id:'p5',name:'Keep',price:600}]},
        {...base,id:'two',name:'Test Sea',x:'qa_sea',shared:true,products:[{...item,id:'p6',name:'Sea',shared:true}]},
        {...base,id:'three',name:'Test Cloud',x:'qa_cloud',products:[{...item,id:'p7',name:'Cloud'}]}
      ];
      const local={circles,name:'QA',activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
      localStorage.setItem(key,JSON.stringify({local,token:'qa-team',memberId:'self',day:1}));
    },key);
    const url='https://pbs.twimg.com/media/sheet';
    await page.route('https://pbs.twimg.com/**',r=>r.fulfill({body:png,contentType:'image/png'}));
    await page.route('**/api/**',async r=>{
      const path=new URL(r.request().url()).pathname;
      if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}});
      if (path!=='/api/personal/artwork') return r.fulfill({status:503,json:{}});
      const query=r.request().postDataJSON(); calls.push(query);
      const account=query.account;
      const names=account==='qa_sea'?['Sea']:account==='qa_cloud'?['Cloud']:['SnowFall','Sunrise','Twin','Keep','Poster'];
      const items=names.map((name,i)=>({name,price:700,kind:'single',art:{url:i===1?url+'B':url,box:[i*120,0,125,500]}}));
      const source='https://x.com/i/web/status/33333';
      return r.fulfill({json:{account,source,menuDay:account==='qa_cloud'?2:1,items,
        cover:{url:'https://pbs.twimg.com/media/cover'},coverSource:'https://x.com/i/web/status/22222',menuArt:{url,pages:[url+'B']}}});
    });
    const circles=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).local.circles,key);
    const submit=type=>page.locator('[data-form='+type+'] [type=submit]').click();
    await page.goto(origin+'/?event=C109&lang=en');
    const button=page.locator('.edition-circle-tools .convert-items');
    await button.waitFor();
    await page.evaluate(async()=>{
      const {saveArtwork}=await import('./artwork.js');
      await saveArtwork('product','p1',await (await fetch('./hinata-64.png')).blob());
    });
    const old=await circles();
    await button.click();
    const checks=page.locator('[data-form=convert-circles] input[type=checkbox]');
    assert.equal(await checks.count(),3);
    assert.equal(calls.length,0);
    for (const c of await checks.all()) await c.check();
    await submit('convert-circles');
    const form=page.locator('[data-form=convert-review]');
    await form.waitFor();
    assert.equal(calls.length,3);
    assert.ok(calls.every(q=>q.manual && q.menu && q.cover && q.retryCrops && !q.knownSource && !q.after && !q.products && !q.memo));
    assert.ok(!JSON.stringify(calls).includes('my private'));
    assert.deepEqual((await circles()).map(c=>c.products),old.map(c=>c.products));
    const rows=form.locator('select');
    assert.deepEqual(await rows.evaluateAll(all=>all.map(s=>s.value)),['0','','','','','0']);
    assert.ok(await form.evaluate(f=>f.scrollWidth<=f.clientWidth+1));
    await rows.nth(1).selectOption('0');
    await submit('convert-review');
    await form.locator('.form-error:not([hidden])').waitFor();
    assert.deepEqual((await circles())[0].products,old[0].products);
    await rows.nth(1).selectOption('1');
    await rows.nth(4).selectOption('new');
    await submit('convert-review');
    await form.waitFor({state:'hidden'});
    await page.reload();await button.waitFor();
    const [a,b,c]=await circles();
    const [first,second]=a.products;
    assert.equal(a.products.length,6);
    assert.equal(a.personalCover.url,'https://pbs.twimg.com/media/cover');
    assert.equal(a.menuArt.url,url);
    assert.equal(a.analysisPending,false);
    assert.equal(c.personalCover,undefined);assert.equal(c.menuArt,undefined);
    assert.equal(first.id,'p1');assert.equal(first.bought,1);assert.equal(first.paid,700);
    assert.equal(first.qty,2);assert.equal(first.memo,'my private text');
    assert.equal(second.name,'Sunrise');assert.equal(second.price,700);assert.equal(second.qty,3);
    assert.equal(second.art.url,url+'B');
    assert.deepEqual(a.products.slice(2,5),old[0].products.slice(2));
    assert.equal(a.products[5].qty,0);assert.equal(a.products[5].shared,false);
    assert.equal(b.products.length,1);assert.equal(b.products[0].shared,true);assert.ok(b.products[0].art.box);
    assert.deepEqual(c.products,old[2].products);
    assert.deepEqual(await page.evaluate(async()=>{
      const {localArtworkBlob,openArtwork}=await import('./artwork.js');
      const dims=[];
      for (const id of ['p1','p2','p6']) {
        const image=await openArtwork(localArtworkBlob('product',id));
        dims.push([image.width,image.height]);image.close();
      }
      return dims;
    }),[[64,256],[64,256],[64,256]]);
    assert.equal(calls.length,3);
    // A single-circle conversion can be closed without changing any item.
    await page.locator('#rows [data-action=circle-open][data-id=one]').first().click();
    await page.locator('[data-form=circle] .convert-items').click();
    assert.equal(await checks.count(),1);
    assert.equal(await checks.isChecked(),true);
    await submit('convert-circles');
    await form.waitFor();
    await page.locator('dialog[open] [data-action=close]').first().click();
    await form.waitFor({state:'hidden'});
    assert.deepEqual((await circles())[0].products,a.products);
    assert.equal(calls.length,4);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'manual crops, private and group, conflict, multi-page and reload PASS');
  } finally { await browser.close(); }
}

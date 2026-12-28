// Exercise a real left drag and native Chromium touch with synthetic data only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium,webkit,devices}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const image=await readFile(new URL('../web/hinata-64.png',import.meta.url));
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({...devices['iPhone 13'],serviceWorkers:'block'});
    page.setDefaultTimeout(7000);
    const errors=[],queries=[],coverRequests=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'standalone',{value:true});
      if (localStorage.getItem('comike-together-v1')) return;
      const circles=Array.from({length:8},(_,i)=>({id:'c'+i,name:i?'Fixture '+i:'@mock_swipe',x:i?'fixture_'+i:'mock_swipe',
        day:2,hall:'',booth:'',memo:'local only',mediaNextAt:Date.now()+86400000,
        products:i?[]:[{id:'old',name:'既刊',kind:'single',qty:2,memo:'private',bought:0},{id:'changed',name:'見本集',price:700,kind:'single',qty:1,bought:0}]}));
      circles[0].artworkSync={event:'C109',account:'mock_swipe',cover:true,menu:true,profile:true,swipe:true,through:Date.now()-600000};
      circles[1].artworkSync={...circles[0].artworkSync,account:'fixture_1',allocations:true,multipleDays:true,identity:true,menuTitles:true};
      circles[3].artworkSync={...circles[1].artworkSync,account:'fixture_3',menuTitles:2};
      circles[3].artworkMatch='imageConflict';
      const local={name:'QA',circles,activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
      localStorage.setItem('comike-together-v1',JSON.stringify({local,token:''}));
    });
    await page.route('https://pbs.twimg.com/**',r=>r.fulfill({body:image,contentType:'image/png'}));
    await page.route('**/api/**',r=>{
      const path=new URL(r.request().url()).pathname;
      if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true,ai:true}});
      if (path==='/api/public-catalog/find-cover') {
        const data=r.request().postDataJSON();
        coverRequests.push(data);
        const choices=['first','next'].map(key=>({url:'https://pbs.twimg.com/media/'+key+'.png'}));
        return r.fulfill({json:{cover:choices[0],coverChoices:choices,source:data.source,placementImage:true}});
      }
      if (path!=='/api/personal/artwork') {errors.push(path);return r.abort();}
      const query=r.request().postDataJSON();
      queries.push(query);
      if (query.account==='fixture_clear') return r.fulfill({json:{account:query.account,noUpdates:true}});
      const source='https://x.com/i/web/status/1234567890',url='https://pbs.twimg.com/media/sample.png';
      if (query.account==='fixture_3') return r.fulfill({status:400,json:{error:'Review',reviewSource:source,
        reviewMenu:{account:query.account,source,cover:{url:'https://pbs.twimg.com/media/confirmed.png'},
          coverSource:'https://x.com/i/web/status/1212121212',disputed:[2],issues:[null,'date'],menuDay:2,menuArt:{url,pages:['https://pbs.twimg.com/media/extra.png']},
          items:[{name:'架空セット',kind:'set',price:500,art:{url,box:[0,0,600,600]}},
            {name:'架空本',kind:'single',price:300,art:{url:'https://pbs.twimg.com/media/extra.png',box:[100,100,500,500]}}]}}});
      return r.fulfill({json:{account:query.account,artist:'青いペン',circleName:'架空文庫',placement:{day:2,hall:'东1',booth:'ア-01a'},
        placementImage:true,coverPlacement:{day:2,hall:'东1',booth:'ア-01a'},coverChoices:[{url},{url:'https://pbs.twimg.com/media/second.png'}],
        placementSource:source,menuArt:{url},source,menuDay:2,cover:{url},coverSource:source,
        items:[{name:'既刊',kind:'single',price:500},{name:'新刊',kind:'single',price:700},{name:'見本集',kind:'single',price:900}]}});
    });
    await page.goto(origin+'/?event=C109&lang=zh');
    // Wait for startup hydration to finish replacing the rows before holding a pointer.
    await page.waitForLoadState('networkidle');
    const row=page.locator('#rows .circle-row').first(),dialog=page.locator('#dialog[open]');
    await row.evaluate(el=>el.scrollIntoView({block:'center'}));
    const {x,y,width,height}=await row.boundingBox();
    const a=x+width-32,b=y+height/2;
    const mouse=page.mouse;
    const begin=async()=>{await mouse.move(a,b);await mouse.down();};
    await begin();
    await mouse.move(a-42,b,{steps:5});
    const button=page.locator('#rows .circle-refresh').first();
    assert.equal(await button.locator('span:visible').innerText(),'更新');
    const small=await button.locator('svg').evaluate(el=>getComputedStyle(el).transform);
    await mouse.move(a-120,b,{steps:6});
    assert.equal(await button.locator('span:visible').innerText(),'松手更新');
    assert.notEqual(await button.locator('svg').evaluate(el=>getComputedStyle(el).transform),small);
    assert.equal(queries.length,0);
    await mouse.move(a-15,b,{steps:5});
    await mouse.up();
    assert.equal(await dialog.count(),0);
    assert.equal(queries.length,0);
    if (engine===chromium) {
      const session=await page.context().newCDPSession(page);
      const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]});
      await touch('touchStart',a,b);
      await touch('touchMove',a-110,b+1);
      await touch('touchCancel');
      assert.equal(queries.length,0);
      await touch('touchStart',a,b);
      for (let dx=10;dx<=120;dx+=10) await touch('touchMove',a-dx,b);
      await touch('touchEnd');
    } else {
      await begin();await mouse.move(a-120,b,{steps:10});await mouse.up();
    }
    await dialog.locator('.batch-results p').first().waitFor();
    assert.deepEqual(queries,[{event:'C109',account:'mock_swipe',cover:true,menu:true,recentCover:true,refreshCircle:true,profile:true,refresh:true,incremental:true,manual:true}]);
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles);
    const [c,other]=await saved();
    assert.deepEqual([c.name,c.artist,c.hall,c.booth,c.memo],['架空文庫','青いペン','东1','ア-01a','local only']);
    assert.deepEqual(c.products.map(p=>[p.name,p.price,p.qty]),[['既刊',500,2],['見本集',700,1],['新刊',700,0]]);
    assert.equal(c.products[0].memo,'private');
    assert.ok(c.personalCover.url && c.menuArt.url);
    assert.equal(other.name,'Fixture 1');
    await dialog.locator('[data-action=use-circle-update]').tap();
    assert.equal((await saved())[0].products[1].price,900);
    await dialog.locator('[data-action=close]').tap();
    await row.locator('.circle-open').tap();
    assert.equal(await dialog.locator('[name=name]').first().inputValue(),'架空文庫');
    await dialog.locator('[data-action=close]').tap();
    const next=page.locator('#rows .circle-row').nth(1);
    await next.evaluate(el=>el.scrollIntoView({block:'center'}));
    const box=await next.boundingBox();
    await mouse.move(a,box.y+20);await mouse.down();await mouse.move(a-124,box.y+20,{steps:8});await mouse.up();
    const apply=dialog.locator('[data-action=use-circle-update]');
    await apply.waitFor();
    assert.equal(queries[1].after,undefined,'a legacy cursor must not hide an earlier menu on swipe');
    assert.equal((await saved())[1].name,'Fixture 1');
    await apply.tap();
    assert.equal((await saved())[1].name,'架空文庫');
    assert.equal(queries.length,2);
    await dialog.locator('[data-action=close]').tap();
    const third=page.locator('#rows .circle-row').nth(2);
    await third.evaluate(el=>el.scrollIntoView({block:'center'}));
    const thirdBox=await third.boundingBox();
    await mouse.move(a,thirdBox.y+25);await mouse.down();await mouse.move(a-20,thirdBox.y+120,{steps:10});await mouse.up();
    assert.equal(queries.length,2);
    assert.equal(await dialog.count(),0);
    await row.locator('.circle-open').tap();
    await dialog.locator('[data-action=circle-media]').tap();
    await dialog.locator('[data-action=choose-cover]').tap();
    const confirm=dialog.locator('[data-form=x-cover-confirm]');
    assert.equal(await confirm.locator('input[name=photo]').count(),2);
    await confirm.locator('input[value="1"]').check();
    await confirm.locator('button[type=submit]').tap();
    await confirm.waitFor({state:'hidden'});
    assert.equal((await saved())[0].personalCover.url,'https://pbs.twimg.com/media/second.png');
    assert.equal(queries.length,2);
    assert.equal(coverRequests.length,0);
    await row.locator('.circle-open').tap();
    await dialog.locator('[data-action=circle-media]').tap();
    await dialog.locator('[data-action=x-discover]').tap();
    await dialog.locator('[name=asset]').selectOption('cover');
    await dialog.locator('[name=source]').fill('https://x.com/mock_swipe/status/92342340124?a=example&s=46');
    await dialog.locator('[data-form=x-discover] [type=submit]').tap();
    await confirm.waitFor();
    assert.equal(coverRequests.length,1);
    assert.equal(coverRequests[0].source,'https://x.com/i/web/status/92342340124');
    assert.equal((await saved())[0].personalCover.url,'https://pbs.twimg.com/media/second.png');
    await confirm.locator('input[value="1"]').check();
    await confirm.locator('button[type=submit]').tap();
    await confirm.waitFor({state:'hidden'});
    assert.equal((await saved())[0].personalCover.url,'https://pbs.twimg.com/media/next.png');
    const disputed=page.locator('#rows .circle-row').nth(3);
    await disputed.evaluate(el=>el.scrollIntoView({block:'center'}));
    const pos=await disputed.boundingBox();
    await mouse.move(a,pos.y+20);await mouse.down();await mouse.move(a-124,pos.y+20,{steps:8});await mouse.up();
    const review=dialog.locator('.menu-check');
    await review.locator('[data-confirm-menu]').waitFor();
    assert.match(await review.locator('figcaption').last().innerText(),/请核对此页/);
    assert.equal(await dialog.locator('.inventory').count(),0);
    assert.equal(queries[2].after,undefined);
    assert.equal(await review.locator('img').count(),2);
    assert.equal((await saved())[3].products.length,0);
    assert.equal((await saved())[3].menuArt,undefined);
    await review.locator('button').tap();
    await dialog.locator('[data-action="batch-stop"]').waitFor({state:'detached'});
    assert.equal(await dialog.locator('.inventory-image img').count(),3);
    assert.match(await dialog.locator('.inventory').innerText(),/2 张品书/);
    assert.match(await dialog.locator('.inventory').innerText(),/单品切图：2 张/);
    await dialog.locator('[data-action=close]').tap();
    await page.reload({waitUntil:'networkidle'});
    const restored=(await saved())[3];
    assert.equal(restored.personalCover.url,'https://pbs.twimg.com/media/confirmed.png');
    assert.equal(restored.menuArt.pages.length,1);
    assert.deepEqual(restored.products.map(p=>p.price),[500,300]);
    await disputed.locator('.circle-open').tap();
    await dialog.locator('[data-action=circle-media]').tap();
    assert.equal(await dialog.locator('.menu-pages img[src^="blob:"]').count(),2);
    assert.equal(queries.length,3);
    await page.evaluate(()=>{
      const key='comike-together-v1',data=JSON.parse(localStorage.getItem(key));
      data.local.circles=[{id:'again',x:'fixture_3',name:'QA',products:[],day:2,artworkMatch:'imageConflict'}];
      data.local.mediaFailedIds=['again'];
      localStorage.setItem(key,JSON.stringify(data));
    });
    await page.reload({waitUntil:'networkidle'});
    await page.locator('[data-action=batch-failed]').tap();
    const openReview=page.locator('[data-action=batch-review]');
    await openReview.waitFor();
    assert.equal(queries.length,4);
    assert.equal((await saved())[0].products.length,0);
    const info=page.locator('[data-artwork-progress]');
    assert.match(await info.innerText(),/待核对/);
    assert.doesNotMatch(await info.innerText(),/检查失败/);
    assert.equal(await info.locator('[data-action=batch-failed]').count(),0);
    await page.reload({waitUntil:'networkidle'});
    await openReview.waitFor();
    assert.equal(queries.length,4);
    await page.evaluate(()=>{
      const key='comike-together-v1',d=JSON.parse(localStorage.getItem(key));
      const c=d.local.circles[0];
      d.local.circles.push({...c,id:'changed',booth:'ア-12a',menuCheck:{...c.menuCheck,id:'changed'}});
      d.local.circles.push({...c,id:'old',menuCheck:{...c.menuCheck,id:'old',expires:Date.now()-1000}});
      localStorage.setItem(key,JSON.stringify(d));
    });
    await page.reload({waitUntil:'networkidle'});
    assert.equal(await openReview.count(),1);
    await openReview.tap();
    assert.match(await review.locator('figcaption').last().innerText(),/请核对印刷日期/);
    await review.locator('[data-confirm-menu]').tap();
    await dialog.locator('[data-action=batch-stop]').waitFor({state:'detached'});
    await dialog.locator('[data-action=close]').tap();
    await page.reload({waitUntil:'networkidle'});
    assert.equal(await page.locator('[data-action=batch-failed]').count(),0);
    assert.equal(await openReview.count(),0);
    assert.deepEqual((await saved())[0].products.map(p=>p.price),[500,300]);
    assert.equal(queries.length,4);
    await page.evaluate(()=>{
      const key='comike-together-v1',d=JSON.parse(localStorage.getItem(key));
      d.local.circles=[{id:'stale',x:'fixture_clear',name:'Old flag',products:[],day:2}];
      d.local.mediaFailedIds=['stale'];
      localStorage.setItem(key,JSON.stringify(d));
    });
    await page.reload({waitUntil:'networkidle'});
    await page.locator('[data-action=batch-failed]').waitFor();
    assert.match(await page.locator('[data-artwork-progress]').innerText(),/上次未记录原因/);
    await row.evaluate(el=>el.scrollIntoView({block:'center'}));
    const staleBox=await row.boundingBox(),sx=staleBox.x+staleBox.width-32,sy=staleBox.y+staleBox.height/2;
    await mouse.move(sx,sy);await mouse.down();await mouse.move(sx-120,sy,{steps:10});await mouse.up();
    await dialog.locator('.batch-results p').first().waitFor();
    await dialog.locator('[data-action=close]').tap();
    await page.reload({waitUntil:'networkidle'});
    assert.equal(await page.locator('[data-action=batch-failed]').count(),0);
    assert.equal(queries.length,5);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': swipe, cancel, update, tap, preserve quantities and review name passed');
  } finally { await browser.close(); }
}

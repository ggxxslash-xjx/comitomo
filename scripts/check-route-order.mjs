// Synthetic local planner only. Do not call external providers.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/api/**',r=>{
      if(new URL(r.request().url()).pathname!=='/api/capabilities') errors.push('Unexpected API call');
      return r.fulfill({json:{viewer:{id:'local',local:true,paid:false},x:false}});
    });
    await page.addInitScript(()=>{
      const key='comike-together-v1';
      if (localStorage.getItem(key)) return;
      const circles=['A','B','C','D','E'].map((name,i)=>({id:'circle-'+name,name:'Fixture '+name,day:i===4?2:1,
        artist:'Painter '+name,x:'sample_'+name,hall:'东1',booth:'ア-1'+i+'a',priority:'must',products:[{id:'p-'+name,name:'Book '+name,qty:1,kind:'single',price:200,stock:i===3?'sold':'available'}]}));
      localStorage.setItem(key,JSON.stringify({day:1,local:{circles,name:'Test',activeDays:[1,2,3],notices:[],checks:{},
        claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]},token:''}));
    });
    const action=(name,scope=page)=>scope.locator('[data-action="'+name+'"]');
    const navigate=()=>page.locator('[data-action=nav][data-id=route]:visible').click();
    const stops=page.locator('[id^=route-stop-]');
    const names=()=>stops.locator('.stop-title strong').allTextContents();
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local);
    await page.goto(origin+'/?event=C109&lang=en');
    await navigate();
    const before=await names();
    assert.equal(before.length,3);
    const last=before.at(-1);
    const query=page.locator('#route-query');
    const result=page.locator('.route-checklist .stop:visible');
    const match=async(text,name)=>{
      await query.fill(text);
      assert.deepEqual(await result.locator('.stop-title strong').allTextContents(),[name]);
    };
    const original=await saved();
    await action('route-search').click();
    assert(await query.evaluate(el=>el===document.activeElement));
    await match('＃３',last);
    assert.equal(await result.locator('.stop-index').innerText(),'3');
    await action('locate-stop',result).click();
    assert.equal(await page.locator('.venue-marker.located').getAttribute('data-id'),'3');
    await action('route-map-return').click();
    assert.equal(await query.inputValue(),'＃３');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'route-stop-1-3');
    await page.locator('.venue-stop-chip[data-id="1"]').click();
    assert.equal(await query.inputValue(),'');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'route-stop-1-1');
    await match('東１ ｱ１１Ａ','Fixture B');
    await match('book b','Fixture B');
    await match('Painter B','Fixture B');
    await match('@Sample_B','Fixture B');
    await query.fill('Book D');
    assert.equal(await result.count(),0);
    assert.equal(await page.locator('.route-sold:visible').count(),1);
    await query.fill('missing <em>');
    assert.equal(await page.locator('.route-checklist [data-route-find]:visible').count(),0);
    assert.equal(await page.locator('.route-checklist .subheading:visible').count(),0);
    assert.match(await page.locator('.route-results').innerText(),/No matches/);
    await action('route-clear').click();
    assert.equal(await result.count(),3);
    assert.deepEqual(await saved(),original);
    await match('#1',before[0]);
    await page.locator('#day-tag-2').click();
    assert.equal(await query.inputValue(),'');
    await page.locator('#day-tag-1').click();
    await action('stop-options',stops.last()).click();
    await action('route-next').click();
    assert.equal((await names())[0],last);
    await page.reload();
    await navigate();
    assert.equal((await names())[0],last);
    await page.locator('#day-tag-2').click();
    assert.deepEqual(await names(),['Fixture E']);
    assert.equal(await action('route-auto').count(),0);
    await page.locator('#day-tag-1').click();
    assert.equal((await names())[0],last);
    await action('route-auto').click();
    assert.deepEqual(await names(),before);
    const beforeSkip=await saved();
    const confirmations=[];
    const respond=async dialog=>{
      confirmations.push([dialog.type(),dialog.message()]);
      if (confirmations.length===1) await dialog.dismiss();
      else await dialog.accept();
    };
    page.on('dialog',respond);
    await action('visit',stops.first()).click();
    assert.equal(confirmations.length,1);
    assert.equal(confirmations[0][0],'confirm');
    assert.ok(confirmations[0][1].includes(before[0]));
    assert.deepEqual(await names(),before);
    assert.deepEqual(await saved(),beforeSkip);
    await action('visit',stops.first()).click();
    assert.equal(confirmations.length,2);
    assert.deepEqual(await names(),before.slice(1));
    await match(before[0],before[0]);
    assert.equal(await result.locator('.stop-index').innerText(),'✓');
    await action('visit',result).click();
    assert.deepEqual(await names(),before);
    assert.equal(confirmations.length,2);
    await action('visit',result).click();
    assert.equal(confirmations.length,3);
    await action('route-clear').click();
    await action('stop-options',stops.last()).click();
    await action('route-later').click();
    assert.equal((await names()).length,1);
    await action('route-auto').click();
    assert.deepEqual(await names(),before.slice(1));
    await action('route-restore').click();
    assert.equal(confirmations.length,3);
    page.off('dialog',respond);
    assert.deepEqual(await names(),before);
    await action('stop-options',stops.last()).click();
    await action('route-later').click();
    assert.deepEqual(await names(),before.slice(0,2));
    await match('#1',before[0]);
    await action('outing-export').click();
    await page.locator('.outing-sheet').waitFor();
    const sheet=page.locator('.outing-sheet');
    assert.equal(await sheet.locator('.sheet-index').count(),2);
    assert.ok((await sheet.innerText()).includes('Revisit at'));
    await action('close',page.locator('#dialog')).click();
    await page.evaluate(()=>{
      const key='comike-together-v1',saved=JSON.parse(localStorage.getItem(key));
      saved.local.routeOrder[1].later[0].at=Date.now()-1000;
      localStorage.setItem(key,JSON.stringify(saved));
    });
    await page.reload();
    await navigate();
    assert.ok((await page.locator('[data-revisit-due]').innerText()).includes(last));
    await action('route-next').click();
    assert.equal((await names())[0],last);
    await action('route-restock').click();
    await action('close',page.locator('#dialog')).click();
    assert.equal((await names()).length,3);
    await action('route-restock').click();
    await action('route-restock-confirm').click();
    assert.ok((await names()).includes('Fixture D'));
    for(const width of [320,390,768]) {
      await page.setViewportSize({width,height:844});
      assert.ok(await page.locator('.route-checklist').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    const state=await saved();
    assert.ok(state.circles.every(c=>c.priority==='must' && c.products[0].qty===1));
    await page.evaluate(()=>{
      const key='comike-together-v1',saved=JSON.parse(localStorage.getItem(key));
      const [a,b,c]=saved.local.circles;
      const book=a.products[0];
      Object.assign(book,{qty:3,bought:1,price:600,paid:500});
      a.products.push({...book,id:'pin',name:'Pin',qty:1,bought:0,price:300},
        {...book,id:'gone',name:'Sold',bought:0,stock:'sold',price:9000},
        {...book,id:'tbd',name:'Pending',qty:1,bought:0,price:null});
      b.products[0].price=0;
      c.products[0].price=null;
      localStorage.setItem(key,JSON.stringify(saved));
    });
    await page.reload();
    await navigate();
    const booth=stops.filter({hasText:'Fixture A'});
    assert.equal(await booth.locator('.stop-total').textContent(),'Remaining total ¥1,500 + 1 unpriced');
    assert.deepEqual(await booth.locator('.route-item-price').allTextContents(),['¥600 × 2 = ¥1,200','¥300','Price to confirm']);
    assert.equal(await stops.filter({hasText:'Fixture B'}).locator('.stop-total').textContent(),'Remaining total ¥0');
    assert.equal(await stops.filter({hasText:'Fixture C'}).locator('.stop-total').textContent(),'Remaining total Price to confirm');
    for(const width of [320,390,768]){
      await page.setViewportSize({width,height:844});
      assert.ok(await booth.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'temporary order, date isolation, skip, revisit, day sheet, restock PASS');
  } finally { await browser.close(); }
}

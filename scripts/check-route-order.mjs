// Synthetic local planner only. Do not call external providers.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    for (const installed of [false,true]) {
      const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
      phone.setDefaultTimeout(6000);
      await phone.route('**/api/**',r=>r.fulfill({json:{viewer:{id:'local',local:true,paid:false},x:false}}));
      await phone.addInitScript(installed=>{
        Object.defineProperty(navigator,'standalone',{value:installed});
        const circles=Array.from({length:4},(_,i)=>({id:'fixture-'+i,name:'Circle '+i,day:1,
          hall:'东1',booth:'ア-'+String(i+1).padStart(2,'0')+'a',priority:'must',
          products:Array.from({length:15},(_,j)=>({id:'p-'+i+'-'+j,name:'Book '+j,price:500,qty:j===0?1:0}))}));
        localStorage.setItem('comike-together-v1',JSON.stringify({day:1,local:{circles,name:'Test',activeDays:[1,2,3],
          notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]},token:''}));
      },installed);
      await phone.goto(origin+'/?event=C109&lang=en');
      const scrollEnd=()=>phone.evaluate(()=>{
        const page=document.querySelector('.standalone-app main.page') || document.scrollingElement;
        page.scrollTop=page.scrollHeight;
        return page.scrollTop;
      });
      const route=phone.locator('[data-action=nav][data-id=route]:visible');
      for (const entry of [route,phone.locator('[data-action=mode][data-id=day]')]) {
        await phone.locator('#rows .circle-row').first().waitFor();
        assert.ok(await scrollEnd()>3000);
        await entry.tap();
        await phone.locator('.route-toolbar').waitFor();
        const position=await phone.evaluate(()=>{
          const rect=selector=>document.querySelector(selector).getBoundingClientRect();
          return {day:rect('.day-btn.active').top,header:rect('header.top').bottom,
            toolbar:rect('.route-toolbar').bottom,members:rect('aside .side:last-child').top};
        });
        assert.ok(position.day>=position.header-1 && position.toolbar<844 && position.members>844,
          JSON.stringify({installed,...position}));
        await phone.locator('[data-action=nav][data-id=circles]:visible').tap();
      }
      await scrollEnd();
      await route.tap();
      await phone.locator('.route-toolbar').waitFor();
      await scrollEnd();
      await route.tap();
      assert.ok((await phone.locator('.route-toolbar').boundingBox()).y>0);
      // Simulate a large section above the stops disappearing on refresh.
      const bottom=await phone.evaluate(()=>{
        const list=document.querySelector('.route-checklist');
        list.style.marginTop='2800px';
        list.scrollIntoView({block:'start'});
        document.querySelector('#buyer').dispatchEvent(new Event('change',{bubbles:true}));
        return document.querySelector('.route-checklist').getBoundingClientRect().bottom;
      });
      assert.ok(bottom>=422);
      await scrollEnd();
      const members=phone.locator('aside .side:last-child');
      const y=(await members.boundingBox()).y;
      await phone.locator('#buyer').dispatchEvent('change');
      assert.ok(Math.abs((await members.boundingBox()).y-y)<2);
      await phone.close();
    }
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
    const order=id=>page.locator('[data-action=checklist-order][data-id="'+id+'"]');
    const mapRows=()=>page.locator('.venue-stop-chip[data-action=map-stop]').allTextContents();
    assert.equal(await order('route').getAttribute('aria-pressed'),'true');
    await action('stop-options',stops.filter({hasText:'Fixture C'})).click();
    await action('route-next').click();
    const planned=await names(),pins=await mapRows(),stored=await saved();
    assert.equal(planned[0],'Fixture C');
    assert.equal(pins.length,3);
    await order('booth').click();
    assert.equal(await order('booth').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await names(),['Fixture A','Fixture B','Fixture C']);
    assert.deepEqual(await stops.locator('.stop-index').allTextContents(),
      (await names()).map(name=>String(planned.indexOf(name)+1)));
    assert.deepEqual(await mapRows(),pins);
    assert.equal(await stops.last().locator('.stop-index.next').innerText(),'1');
    await match('#1','Fixture C');
    await action('locate-stop',result).click();
    assert.equal(await page.locator('.venue-marker.located').getAttribute('data-id'),'1');
    await action('route-map-return').click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'route-stop-1-1');
    assert.equal(await query.inputValue(),'#1');
    await order('route').click();
    assert.equal(await query.inputValue(),'#1');
    await action('route-clear').click();
    assert.deepEqual(await names(),planned);
    assert.deepEqual(await saved(),stored);
    await action('route-auto').click();
    assert.deepEqual(await names(),before);
    const beforeSkip=await saved();
    const skip=page.locator('#dialog[open]');
    const clear=skip.locator('[name=skip-clear]');
    const confirmSkip=action('skip-confirm',skip);
    await action('visit',stops.first()).click();
    assert.ok((await skip.innerText()).includes(before[0]));
    assert.equal(await clear.isChecked(),false);
    await clear.check();
    assert.equal(await confirmSkip.innerText(),'Delete and skip');
    assert.ok(await skip.locator('[data-skip-warning]').isVisible());
    await action('close',skip).last().click();
    assert.deepEqual(await names(),before);
    assert.deepEqual(await saved(),beforeSkip);
    await action('visit',stops.first()).click();
    assert.equal(await clear.isChecked(),false);
    await confirmSkip.click();
    assert.deepEqual((await saved()).circles,beforeSkip.circles);
    assert.deepEqual(await names(),before.slice(1));
    await match(before[0],before[0]);
    assert.equal(await result.locator('.stop-index').innerText(),'✓');
    await action('visit',result).click();
    assert.deepEqual(await names(),before);
    assert.equal(await skip.count(),0);
    await action('visit',result).click();
    await confirmSkip.click();
    await action('route-clear').click();
    await action('stop-options',stops.last()).click();
    await action('route-later').click();
    assert.equal((await names()).length,1);
    await action('route-auto').click();
    assert.deepEqual(await names(),before.slice(1));
    await action('route-restore').click();
    assert.equal(await skip.count(),0);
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
    const localStock=page.locator('form[data-form="local-stock"]');
    const fixture=stops.filter({hasText:'Fixture D'});
    await action('local-stock',fixture).click();
    await localStock.locator('[data-sold=all]').click();
    await action('close',page.locator('#dialog')).click();
    assert.equal(await fixture.count(),1);
    await action('local-stock',fixture).click();
    await localStock.locator('input[type=checkbox]').check();
    await localStock.locator('[type=submit]').click();
    await localStock.waitFor({state:'hidden'});
    assert.equal(await fixture.count(),0);
    assert.equal((await saved()).circles.find(c=>c.name==='Fixture D').products[0].stock,'sold');
    await action('route-restock').click();
    await action('route-restock-confirm').click();
    assert.equal(await fixture.count(),1);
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
      b.products.push(...Array.from({length:15},(_,i)=>({...b.products[0],id:'extra-'+i,name:'Extra '+i,qty:0})));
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
    await page.setViewportSize({width:320,height:740});
    await action('visit',booth).click();
    assert.match(await skip.innerText(),/unpurchased items \(3\)/);
    await clear.check();
    assert.match(await skip.innerText(),/Book A × 2/);
    assert.doesNotMatch(await skip.innerText(),/Sold/);
    assert.ok(await skip.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    await confirmSkip.click();
    const after=(await saved()).circles.find(c=>c.name==='Fixture A');
    assert.equal(after.priority,'hold');
    assert.equal(after.priorityEdited,true);
    assert.deepEqual(after.products.map(p=>[p.id,p.qty,p.bought]),[['p-A',1,1],['gone',3,0]]);
    assert.equal(after.products[0].paid,500);
    const unselected=(await saved()).circles.find(c=>c.name==='Fixture B').products.filter(p=>!p.qty);
    assert.equal(unselected.length,15);
    await action('visit',stops.filter({hasText:'Fixture B'})).click();
    assert.match(await skip.innerText(),/unpurchased items \(1\)/);
    await clear.check();
    assert.match(await skip.innerText(),/Book B × 1/);
    assert.doesNotMatch(await skip.innerText(),/Extra/);
    await confirmSkip.click();
    await page.reload();
    await navigate();
    const persisted=(await saved()).circles;
    assert.equal(persisted.find(c=>c.name==='Fixture B').priority,'hold');
    assert.deepEqual(persisted.find(c=>c.name==='Fixture B').products,unselected);
    assert.equal(persisted.find(c=>c.name==='Fixture E').products[0].qty,1);
    assert.equal(await booth.count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'temporary order, date isolation, skip, revisit, day sheet, restock PASS');
  } finally { await browser.close(); }
}

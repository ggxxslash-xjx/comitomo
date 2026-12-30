import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    page.setDefaultTimeout(5000);
    const errors=[],calls=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/api/**',r=>{
      const endpoint=new URL(r.request().url()).pathname;
      if (endpoint==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}});
      if (endpoint!=='/api/personal/passages') { errors.push(endpoint);return r.abort(); }
      calls.push(r.request().postDataJSON());
      const checked=Date.parse('2026-12-29T02:00Z');
      return r.fulfill({json:{checked,notices:[{at:checked-1000,id:'11223',kind:'closed',sections:['bridge']}]}});
    });
    await page.addInitScript(()=>{
      const now=Date.parse('2026-12-29T02:00Z');
      Date.now=()=>now;
      Object.defineProperty(navigator,'geolocation',{value:{
        watchPosition:cb=>{window.sendPosition=cb;return 9;},
        clearWatch:id=>{window.cleared=id;},
        getCurrentPosition:ok=>ok({coords:{latitude:35.62886,longitude:139.79472,accuracy:25}})}});
      localStorage.setItem('comike-together-v1',JSON.stringify({day:1,local:{circles:[],name:'Test',activeDays:[1,2,3],notices:[],checks:{},
        claims:{},tickets:{},starts:{},completed:[],currentSpot:{1:{at:now-5000,hall:'东1',booth:'ア-14a'}},visited:{},shortfalls:[]},token:''}));
    });
    await page.goto(origin+'/?event=C109&lang=en');
    await page.locator('[data-action=nav][data-id=route]:visible').click();
    const button=key=>page.locator('[data-path="'+key+'"]');
    const picker=key=>page.locator('[data-path-select="'+key+'"]');
    await button('toggle').click();
    assert.equal(await picker('start').inputValue(),'东1');
    const show=level=>page.locator('.stack-tabs [data-level="'+level+'"]').click();
    const plane=()=>page.locator('[data-storey]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.storey)));
    const tap=id=>page.locator('[data-landmark="'+id+'"] ellipse').last().click();
    const segments=()=>page.locator('[data-guide-segment]').count();
    assert.equal(await page.locator('.stack-cosplay [data-area]').count(),4);
    for (const dest of ['east8','antenna','roof','garden']) {
      const area=page.locator('[data-area="'+dest+'"]');
      await area.click();
      assert.equal(await area.getAttribute('aria-pressed'),'true');
      assert.equal(await picker('end').inputValue(),dest);
      assert.equal(await page.locator('.guide-steps li').last().getAttribute('data-node'),dest);
      assert.ok(await segments()>0);
    }
    assert.ok(await page.locator('.stack-cosplay').evaluate(el=>el.scrollWidth<=el.clientWidth));
    await picker('end').selectOption('西2');
    await button('flow-match').click();
    const activeFlow=()=>page.locator('.flow-options [aria-pressed=true]').getAttribute('data-flow');
    assert.equal(await activeFlow(),'3');
    assert.equal(await segments(),0);
    await picker('start').selectOption('西1');
    await picker('end').selectOption('东1');
    assert.equal(await activeFlow(),'4');
    await picker('start').selectOption('南2');
    assert.equal(await activeFlow(),'10');
    await page.locator('g[data-flow="6"]').click();
    assert.equal(await activeFlow(),'6');
    assert.match(await page.locator('.flow-summary').textContent(),/15:03/);
    await page.locator('g[data-flow="8"]').press('Enter');
    assert.match(await page.locator('.flow-summary').textContent(),/up only/);
    await page.locator('button[data-flow="8"]').click();
    assert.equal(await page.locator('[data-flow-line][opacity="1"]').count(),10);
    for (const width of [320,390,768]) {
      await page.setViewportSize({width,height:844});
      assert(await page.locator('.flow-map').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await page.setViewportSize({width:390,height:844});
    await button('stack').click();
    assert.equal(await picker('start').inputValue(),'南2');
    assert.equal(await picker('end').inputValue(),'东1');
    await show(1);
    await tap('antenna');
    await button('origin').click();
    assert.equal(await picker('start').inputValue(),'antenna');
    await tap('garden');
    await button('target').click();
    assert.equal(await picker('end').inputValue(),'garden');
    await picker('start').selectOption('东1');
    assert.equal(calls.length,0);
    await picker('end').selectOption('atrium');
    assert.deepEqual(await plane(),[1,2,4]);
    assert.equal(await segments(),5);
    assert.equal(await page.locator('.guide-steps').isVisible(),false);
    await page.locator('.guide-list summary').click();
    assert.equal(await page.locator('.guide-steps li').count(),6);
    await page.locator('.guide-list summary').click();
    for(const f of [1,2,4]) {
      await show(f);
      assert.deepEqual(await plane(),[f]);
      assert.equal(await picker('start').inputValue(),'东1');
      assert.equal(await picker('end').inputValue(),'atrium');
    }
    await tap('upperWest');
    await button('target').click();
    assert.equal(await picker('end').inputValue(),'upperWest');
    await show(1);
    await button('arrive').click();
    assert.equal(await picker('start').inputValue(),'gallery');
    assert.deepEqual(await plane(),[1]);
    await button('arrive').click();
    assert.deepEqual(await plane(),[2]);
    await button('arrive').click();
    await button('arrive').click();
    await button('arrive').click();
    assert.equal(await picker('start').inputValue(),'atrium');
    await button('arrive').click();
    assert.equal(await picker('start').inputValue(),'roof');
    await button('arrive').click();
    assert.deepEqual(await plane(),[4]);
    assert.equal(await picker('start').inputValue(),'upperWest');
    await show(0);
    await tap('东1');
    await button('origin').click();
    assert.equal(await picker('start').inputValue(),'东1');
    for (const dest of ['bus','taxi','rinkai','yuri']) {
      await page.locator('[data-exit="'+dest+'"]').click();
      assert.equal(await picker('end').inputValue(),dest);
      assert.equal(await page.locator('.guide-steps li').last().getAttribute('data-node'),dest);
    }
    const count=await segments();
    await button('history').click();
    assert.equal(await page.locator('.stack-reference li').count(),4);
    assert.equal(await segments(),count);
    await button('history').click();
    await tap('rinkai');
    assert.equal(await button('origin').count(),0);
    await button('target').click();
    assert.equal(await picker('end').inputValue(),'rinkai');
    await button('zoom').click();
    assert(await page.locator('.stack-scroll').evaluate(el=>el.scrollWidth>el.clientWidth));
    await button('zoom').click();
    await show(1);
    await tap('南1');
    await button('origin').click();
    await show(4);
    await tap('upperSouth');
    await button('target').click();
    assert.equal(await page.locator('[data-guide-segment="南1 near"]').count(),1);
    await button('recent').click();
    await picker('end').selectOption('南2');
    await button('track').click();
    await page.evaluate(()=>window.sendPosition({coords:{latitude:35.63138,longitude:139.79762,accuracy:25}}));
    assert.equal(await picker('start').inputValue(),'东1');
    await button('toggle').click();
    assert.equal(await page.evaluate(()=>window.cleared),9);
    await button('toggle').click();
    await button('gps').click();
    assert.equal(await picker('start').inputValue(),'');
    await button('recent').click();
    await button('arrive').click();
    assert.equal(await picker('start').inputValue(),'gallery');
    await page.locator('.guide-avoid summary').click();
    const bridge=page.locator('button[data-node=bridge]');
    await bridge.click();
    assert.equal(await page.locator('.guide-steps').count(),0);
    assert.equal(await segments(),0);
    assert.equal(await page.locator('[data-landmark=bridge]').textContent().then(x=>x.includes('×')),true);
    await bridge.click();
    assert.equal(await page.locator('.guide-steps').count(),1);
    assert.equal(calls.length,0);
    await button('refresh').click();
    await page.locator('.guide-alerts a').waitFor();
    assert.deepEqual(calls,[{event:'C109',day:1}]);
    assert.equal(await page.locator('.guide-steps').count(),0);
    assert.equal(await segments(),0);
    assert.equal(await page.locator('[data-landmark=bridge]').textContent().then(x=>x.includes('×')),true);
    await page.context().setOffline(true);
    await page.locator('.guide-status').filter({hasText:'Offline'}).waitFor();
    assert.equal(await button('refresh').isDisabled(),true);
    await button('flat').click();
    assert.equal(await page.locator('[data-flow-line="3"] polyline').count(),0);
    assert.equal(await page.locator('[data-flow-line="10"] polyline').count(),0);
    assert.equal(calls.length,1);
    await button('stack').click();
    await picker('start').selectOption('西1');
    await picker('end').selectOption('exit');
    assert.equal(await page.locator('.guide-steps li').count(),5);
    for (const width of [320,390,768]) {
      await page.setViewportSize({width,height:844});
      await button('zoom').click();
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await button('zoom').click();
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'C109 location, manual closure, notice, offline and exit OK');
  }finally{await browser.close();}
}

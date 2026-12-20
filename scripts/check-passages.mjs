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
    await bridge.click();
    assert.equal(await page.locator('.guide-steps').count(),1);
    assert.equal(calls.length,0);
    await button('refresh').click();
    await page.locator('.guide-alerts a').waitFor();
    assert.deepEqual(calls,[{event:'C109',day:1}]);
    assert.equal(await page.locator('.guide-steps').count(),0);
    await page.context().setOffline(true);
    await page.locator('.guide-status').filter({hasText:'Offline'}).waitFor();
    assert.equal(await button('refresh').isDisabled(),true);
    await picker('start').selectOption('西1');
    await picker('end').selectOption('exit');
    assert.equal(await page.locator('.guide-steps li').count(),5);
    for (const width of [320,390,768]) {
      await page.setViewportSize({width,height:844});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'C109 location, manual closure, notice, offline and exit OK');
  }finally{await browser.close();}
}

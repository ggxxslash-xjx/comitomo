// Simulate a policy change on a browser which already has a daily pause and failed circle searches.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({serviceWorkers:'block'});
    const calls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.clock.install();
    await page.addInitScript(()=>{
      const key='comike-together-v1';
      if (localStorage.getItem(key)) return;
      const later=Date.now()+3600000;
      const circles=[
        {name:'空の森',artist:'青空'},
        {name:'空の森',artist:'青空'},
        {name:'仮工房',artist:'山田',artworkMatch:'unresolved',mediaNextAt:later},
        {name:'同じ',artist:' 同 じ '},
        {name:'別の森',artist:'青空'},
        {name:'直接',artist:'不使用',x:'mock_direct'},
        {name:'一回',artist:'使わない'},
        {name:'未定',artist:''},
        {name:'衝突',artist:'曇り'}
      ].map((c,i)=>({...c,id:'mock-'+i,day:2,hall:'东1',booth:'ア-01a',products:[],memo:'private note'}));
      const local={circles,name:'QA',activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],
        currentSpot:{},visited:{},shortfalls:[],mediaXDailyLimit:300,mediaRetryAt:later,mediaError:'本站为此账号设置的每日 X 调用次数已用完。'};
      localStorage.setItem(key,JSON.stringify({local,token:''}));
    });
    await page.route('**/api/**',async r=>{
      const path=new URL(r.request().url()).pathname;
      if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true,xManualDailyLimit:null}});
      if (path!=='/api/personal/artwork') return r.fulfill({json:{}});
      const query=r.request().postDataJSON();
      calls.push(query);
      const {circleName,artistName,account}=query;
      const match=account || (circleName==='一回'?'mock_first':artistName==='青空'?'mock_sky':artistName==='曇り'?'mock_other':'');
      return r.fulfill({json:match?{account:match,matchStatus:'noPost',
        ...(artistName==='青空'?{matchedCircleNames:['空の森']}:{}),
        ...(artistName==='曇り'?{placement:{day:1,hall:'东1',booth:'ア-01a'}}:{})}:{unresolved:true}});
    });
    await page.goto(origin+'/?event=C109&lang=zh');
    await page.locator('[data-action=batch-open]').waitFor();
    await page.clock.fastForward(301000);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(700);
    assert.equal(calls.length,0);
    await page.locator('[data-action=batch-open]').click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles.every(c=>c.artworkCheckedAt),null,{timeout:12000});
    const local=await page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local);
    assert.equal(local.mediaError,undefined);
    assert.equal(local.mediaRetryAt,undefined);
    assert.deepEqual(local.circles.map(c=>c.x || ''),['mock_sky','mock_sky','','','','mock_direct','mock_first','','']);
    assert.deepEqual(calls.filter(q=>q.artistName).map(q=>q.artistName).sort(),['青空','山田','曇り'].sort());
    assert.equal(calls.filter(q=>q.circleName==='空の森').length,1);
    assert.ok(!calls.some(q=>q.circleName==='仮工房'));
    assert.ok(calls.findIndex(q=>q.circleName==='空の森')<calls.findIndex(q=>q.artistName==='青空'));
    for (const q of calls) {
      assert.equal([q.artistName,q.account,q.circleName].filter(Boolean).length,1);
      assert.ok(!('memo' in q || 'booth' in q || 'day' in q));
    }
    const total=calls.length;
    await page.reload();
    await page.locator('#rows .circle-row').first().waitFor();
    await page.waitForTimeout(750);
    assert.equal(calls.length,total);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': daily pause recovery, one pen-name fallback, privacy, conflicts and reload passed');
  } finally { await browser.close(); }
}

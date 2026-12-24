// Exercise personal X placement and offline name cleanup in an isolated browser.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const display='架空ペン 水曜日 東地区 “Ａ”ブロック－37ab (東７ホール)';
const placement={day:2,hall:'东7',booth:'A-37ab'};
const source='https://x.com/fixture_profile', key='comike-together-v1';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const errors=[],unexpected=[],artwork=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/api/**',async route=>{
      const request=route.request(),path=new URL(request.url()).pathname;
      if (path==='/api/capabilities') return route.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}});
      if (path==='/api/personal/placement') return route.fulfill({json:{status:'found',artist:'架空ペン',placement,source}});
      if (path==='/api/personal/artwork') {
        const query=request.postDataJSON();
        artwork.push(query);
        if (query.account==='qa_season') return route.fulfill({json:{account:query.account,noUpdates:true,through:1798000000000,
          placement:{day:3,booth:'ス-14'},placementSource:'https://x.com/qa_season'}});
        return route.fulfill({json:query.account==='fixture_profile'?{account:query.account,artist:'架空ペン',circleName:'見本スタジオ',placement,placementSource:source}:{}});
      }
      unexpected.push(path);
      return route.abort();
    });
    await page.goto(origin+'/?event=C109&lang=en');
    await page.locator('.edition-circle-tools [data-action=x-discover]').click();
    await page.locator('[name=account]').fill('@fixture_profile');
    await page.locator('[data-form=x-discover] [type=submit]').click();
    const preview=page.locator('[data-form=x-discover-confirm]');
    assert.equal(await preview.locator('[name=day]').inputValue(),'2');
    assert.equal(await preview.locator('[name=hall]').inputValue(),'东7');
    assert.equal(await preview.locator('[name=booth]').inputValue(),'A-37ab');
    assert.equal(await preview.locator('.placement-result a').getAttribute('href'),source);
    await preview.locator('[type=submit]').click();
    await page.locator('#rows [data-action=circle-open]').first().click();
    assert.equal(await page.locator('dialog [name=artist]').inputValue(),'架空ペン');
    assert.equal(await page.getByRole('link',{name:'View X profile'}).getAttribute('href'),source);
    await page.locator('dialog [data-action=close]').click();
    await page.evaluate(({display,key})=>{
      const saved=JSON.parse(localStorage.getItem(key)), base=saved.local.circles[0];
      Object.assign(base,{artist:display,day:0,booth:'',hall:'',mediaNextAt:Date.now()+86400000});
      saved.local.circles.push({...base,id:crypto.randomUUID(),name:'同人サークル',artist:'名義＠Home＠C109三日目 西2さ31a',x:'qa_alias',day:3,hall:'西2',booth:'さ-31a'});
      saved.local.circles.push({...base,id:crypto.randomUUID(),name:'見本工房',artist:'星の見本🍀C109・3日目【東1・ウ-29ab】🍀FANBOX・fantia更新',x:'qa_bracket'});
      const old={products:[],id:'qa_repeat',name:'試作部',x:'qa_repeat',artist:'見本',day:2,hall:'东2',booth:'ス-12a'};
      saved.local.circles.push({products:[],day:0,hall:'',booth:'',id:'qa_season',name:'試作工房',x:'qa_season',artist:'見本',inheritedFrom:'C108',
        artworkSync:{event:'C109',account:'qa_season',menu:true,cover:true,profile:true,through:1797777700000}},old);
      localStorage.setItem(key+':C108',JSON.stringify({local:{...saved.local,circles:[{...old,id:'prior'}]}}));
      localStorage.setItem(key,JSON.stringify(saved));
    },{key,display});
    await page.reload();
    await page.locator('.edition-circle-tools [data-action=batch-open]').click();
    await page.waitForFunction(key=>{
      const circles=JSON.parse(localStorage.getItem(key)).local.circles;
      return circles[0].day===2 && circles[0].artist==='架空ペン' && circles[1].artist==='名義＠Home' && circles[3].day===3;
    },key);
    const circles=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).local.circles,key);
    assert.deepEqual(circles.slice(0,3).map(c=>[c.day,c.hall,c.booth]),[[2,'东7','A-37ab'],[3,'西2','さ-31a'],[3,'东1','ウ-29ab']]);
    assert.equal(circles[4].reviewBooth,true);
    assert.deepEqual([circles[3].day,circles[3].hall,circles[3].booth],[3,'东2','ス-14']);
    const pending=artwork.filter(q=>q.account==='qa_season');
    assert.equal(pending.length,1);
    assert.ok(pending[0].profile && pending[0].checkDay && pending[0].manual);
    assert.equal(pending[0].after,1797777700000);
    assert.equal(circles[2].artist,'星の見本🍀');
    assert.equal(circles[0].name,'見本スタジオ');
    assert.equal(circles[2].name,'見本工房');
    assert.equal(circles[1].name,'同人サークル');
    assert.ok(artwork.some(q=>q.account==='fixture_profile' && q.profile));
    assert.ok(!JSON.stringify(artwork).includes('名義'));
    assert.deepEqual(unexpected,[]);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': profile source, Day 2 / East 7 A-37ab, and existing names on two days verified.');
  } finally { await browser.close(); }
}

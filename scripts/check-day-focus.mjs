import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
async function api(path,who,data,method=data?'POST':'GET',expected=200) {
  const response=await fetch(origin+'/api/'+path,{method,headers:{
    ...(who?{Authorization:'Bearer '+who.token}:{}),...(data?{'Content-Type':'application/json'}:{})
  },body:data?JSON.stringify(data):undefined});
  const result=await response.json();
  assert.equal(response.status,expected,result.error);
  return result;
}
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  const owner=await api('team',null,{team:'Offline QA',name:'Buyer',event:'C109'},'POST',201);
  const peer=await api('join',null,{invite:owner.invite,name:'Peer',event:'C109'},'POST',201);
  try {
    const item=qty=>({id:crypto.randomUUID(),name:'Sample book',price:500,kind:'single',qty,stock:'available'});
    const circles=['must','want','hold','optional','hold','optional'].map((priority,i)=>({
      id:crypto.randomUUID(),name:'Fixture '+i,day:2,hall:'东1',booth:'ア-1'+i+'a',priority,shared:i===5,
      products:i===0?[]:[item(i===4?1:0)]
    }));
    for (const day of [1,3]) {
      circles.push({id:crypto.randomUUID(),name:'Fixture '+(day===1?6:7),day,hall:'东1',
        booth:day===1?'ア-16a':'ア-17a',priority:'must',shared:false,products:[item(1)]});
    }
    const friend={...circles[5],id:crypto.randomUUID(),products:[item(1)]};
    await api('member',peer,{revision:0,doc:{name:'Peer',activeDays:[2],circles:[friend]}},'PUT');
    const snapshot=await api('team',owner);
    const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Los_Angeles'});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.addInitScript(({snapshot,token,circles})=>{
      const key='comike-together-v1';
      const local={name:'Buyer',circles,activeDays:[2],claims:{},checks:{},notices:[],starts:{},tickets:{},completed:[],visited:{},currentSpot:{},shortfalls:[]};
      localStorage.setItem(key,JSON.stringify({local,token,day:2,memberId:snapshot.myId}));
      localStorage.setItem(key+':team-cache',JSON.stringify(snapshot));
    },{snapshot,token:owner.token,circles});
    await page.clock.setFixedTime(new Date('2026-12-28T14:59:59Z'));
    await page.goto(origin+'/?event=C109&lang=en');
    const toggle=page.locator('.mode-btn[data-id="day"]');
    await toggle.waitFor();
    const hint=()=>toggle.evaluate(b=>b.classList.contains('is-today'));
    const time=async date=>{
      await page.clock.setFixedTime(new Date(date));
      await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
    };
    assert.equal(await hint(),false);
    await time('2026-12-28T15:00:00Z');
    assert.equal(await hint(),true);
    assert.match(await toggle.evaluate(b=>getComputedStyle(b).animationName),/event-today/);
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await toggle.evaluate(b=>getComputedStyle(b).animationName),'none');
    await toggle.click();
    assert.equal(await hint(),false);
    const note=page.locator('.day-filter-note');
    await note.waitFor();
    const check=(text,ids)=>assert.deepEqual([...new Set(text.match(/Fixture \d/g))].sort(),ids.map(i=>'Fixture '+i),text.slice(0,350));
    check(await page.locator('.route-map').innerText(),[0,1,4,5]);
    check(await page.locator('.route-checklist').innerText(),[0,1,4,5]);
    await page.locator('.mobile-nav [data-id=circles]').click();
    await note.waitFor();
    const rows=page.locator('#rows');
    check(await rows.innerText(),[0,1,4,5]);
    await rows.locator('.circle-entry').filter({hasText:'Fixture 4'}).locator('[data-delta="-1"]').click();
    check(await rows.innerText(),[0,1,5]);
    await page.locator('.mode-btn[data-id=prep]').click();
    check(await rows.innerText(),[0,1,2,3,4,5]);
    assert.equal(await note.count(),0);
    const selectDay=day=>page.locator('#day-tag-'+day).click();
    const showAll=()=>page.locator('.circles-card [data-action=list-edition]').click();
    const tab=id=>page.locator('.mobile-nav [data-id="'+id+'"]').click();
    const dates=()=>rows.locator('.circle-date').allTextContents();
    await selectDay(1);
    check(await rows.innerText(),[6]);
    assert.deepEqual(await dates(),['12/29']);
    await showAll();
    check(await rows.innerText(),[0,1,2,3,4,5,6,7]);
    await tab('route');
    await selectDay(3);
    check(await page.locator('.route-checklist').innerText(),[7]);
    await tab('circles');
    check(await rows.innerText(),[7]);
    assert.deepEqual(await dates(),['12/31']);
    await showAll();
    await toggle.click();
    await tab('circles');
    check(await rows.innerText(),[7]);
    assert.deepEqual(await dates(),['12/31']);
    await showAll();
    check(await rows.innerText(),[0,1,5,6,7]);
    await selectDay(3);
    check(await rows.innerText(),[7]);
    await selectDay(1);
    check(await rows.innerText(),[6]);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles.map(c=>c.day)),[2,2,2,2,2,2,1,3]);
    await page.locator('.mode-btn[data-id=prep]').click();
    check(await rows.innerText(),[6]);
    await time('2026-12-31T14:59:59Z');
    assert.equal(await hint(),true);
    await time('2026-12-31T15:00:00Z');
    assert.equal(await hint(),false);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'day focus OK');
  } finally { await browser.close(); }
}

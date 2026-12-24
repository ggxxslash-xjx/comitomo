// Local browser regression. The dates and announcements below are synthetic.
import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
    const requests=[],errors=[],teamWrites=[];
    let response={status:'missing'}, status=200;
    const profile={id:'local',local:true,paid:true};
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',r=>{if (r.method()!=='GET' && !r.url().endsWith('/api/personal/placement')) teamWrites.push(new URL(r.url()).pathname);});
    await page.route('**/api/capabilities',r=>r.fulfill({json:{viewer:profile,x:false,sync:true}}));
    await page.route('**/api/personal/placement',async r=>{
      requests.push(r.request().postDataJSON());
      assert.equal(await r.request().headerValue('authorization'),null);
      await r.fulfill({status,json:response});
    });
    await page.goto(origin+'/?event=C109&lang=en');
    // Self-hosted planners can contain samples restored from a public-demo backup.
    await page.evaluate(async()=>{
      const {demoGroup}=await import('./demo-group.js');
      for (const edition of ['C108','C109']) {
        const {circles,claims}=demoGroup(edition);
        const local={name:'QA',circles,claims,checks:{},starts:{},tickets:{},activeDays:[1,2],
          visited:{},currentSpot:{},notices:[],completed:[],shortfalls:[]};
        localStorage.setItem('comike-together-v1'+(edition==='C108'?':C108':''),JSON.stringify({local,token:''}));
      }
    });
    await page.reload();
    const preview=page.locator('form[data-form=x-discover-confirm]');
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles);
    async function search(account) {
      await page.locator('.edition-circle-tools [data-action=x-discover]').click();
      const form=page.locator('form[data-form=x-discover]');
      await form.locator('[name=account]').fill(account);
      await form.locator('[type=submit]').click();
      await preview.waitFor();
    }
    async function confirm() {
      await preview.locator('[type=submit]').click();
      await preview.waitFor({state:'hidden'});
    }
    status=429; response={error:'X is temporarily rate limiting requests.'};
    await search('@qa_cancelled');
    assert.match(await preview.innerText(),/could not be completed/);
    assert.match(await preview.innerText(),/will remove the C108 and C109 demo data/);
    await page.locator('dialog[open] [data-action=close]').click();
    assert.equal((await saved()).length,36);
    status=200; response={status:'missing'};
    await search('@fixture_profile');
    assert.match(await preview.locator('.placement-result').innerText(),/No X announcement/);
    assert.equal(await preview.locator('[name=day]').inputValue(),'0');
    await confirm();
    assert.match(await page.locator('#toast').innerText(),/Demo data removed/);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1:C108')).local.circles.length),0);
    const frame=page.locator('.day-workspace');
    const rows=frame.locator('#active-day-content #rows');
    async function checkListPosition(allDays) {
      assert.equal(await page.locator('.circles-card').count(),1);
      const heading=frame.locator('.circles-card h2');
      const dayTag=frame.locator('legend [aria-pressed=true]');
      const [tag,title]=await Promise.all([dayTag.boundingBox(),heading.boundingBox()]);
      assert.ok(tag && title && title.y >= tag.y+tag.height,'circle list follows the day selector');
      assert.equal(await frame.locator('.day-context p').innerText(),allDays
        ?'The circle list covers every day of this event. Other sections show the selected day.':'This frame shows the selected day’s plans.');
    }
    await checkListPosition(true);
    const entry=rows.locator('.circle-entry').filter({hasText:'@fixture_profile'});
    assert.match(await entry.innerText(),/Date unconfirmed/);
    assert.match(await page.locator('.edition-circle-tools').innerText(),/1 circles this edition/);
    const [original]=await saved();
    assert.equal(original.day,0);
    assert.equal(original.shared,false);
    const rowButton=entry.locator('[data-action=circle-open]');
    assert.ok(await rowButton.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    }), 'saved row is visible and tappable on the phone');
    await rowButton.click();
    assert.equal(await page.locator('dialog[open] [name=x]').inputValue(),'@fixture_profile');
    await page.locator('dialog[open] [data-action=close]').click();
    await page.reload();
    await rowButton.waitFor();
    await checkListPosition(true);
    await page.locator('.circles-card [data-action=list-day]').click();
    assert.equal(await rows.locator('.circle-entry').count(),0);
    await page.locator('#query').fill('@FIXTURE_PROFILE');
    await rows.locator('[data-action=list-edition]').click();
    assert.equal(await entry.count(),1);
    response={status:'found',placement:{day:3},source:'https://x.com/i/web/status/12345678901'};
    await search('https://x.com/FIXTURE_PROFILE?s=11');
    assert.equal(await preview.locator('[name=day]').inputValue(),'3');
    assert.equal(await preview.locator('.placement-result a').getAttribute('href'),response.source);
    await confirm();
    const [updated]=await saved();
    assert.equal(updated.id,original.id);
    assert.equal(updated.boothSource,response.source);
    assert.equal(updated.day,3);
    assert.match(await page.locator('#rows').innerText(),/fixture_profile/);
    assert.equal(await page.locator('#active-day-content #rows .circle-entry').count(),1);
    response={...response,placement:{day:3,hall:'东1',booth:'ク-56ab'},circleName:'見本屋さん'};
    await search('@FIXTURE_PROFILE');
    assert.equal(await preview.locator('[name=name]').inputValue(),'見本屋さん');
    await confirm();
    const [renamed]=await saved();
    assert.equal(renamed.id,original.id);
    assert.equal(renamed.name,'見本屋さん');
    assert.equal((await saved()).length,1);
    for (const day of [1,2,3]) {
      await page.locator('[data-action=day][data-id="'+day+'"]').click();
      await checkListPosition(false);
      assert.equal(await rows.locator('.circle-entry').count(),day===3?1:0);
    }
    response={status:'ambiguous'};
    await search('@qa_ambiguous');
    assert.match(await preview.locator('.placement-result').innerText(),/conflicting booth/);
    assert.equal(await preview.locator('[name=day]').inputValue(),'0');
    await confirm();
    status=429; response={error:'X is temporarily rate limiting requests.'};
    await search('@qa_rate_limit');
    assert.match(await preview.locator('.placement-result').innerText(),/could not be completed.*rate limiting/);
    await confirm();
    await page.context().setOffline(true);
    await search('@qa_offline');
    assert.match(await preview.locator('.placement-result').innerText(),/Offline/);
    await confirm();
    assert.equal((await saved()).filter(c=>!c.day).length,3);
    assert.deepEqual(requests.map(r=>r.account),['qa_cancelled','fixture_profile','fixture_profile','fixture_profile','qa_ambiguous','qa_rate_limit']);
    assert.ok(requests.every(r=>JSON.stringify(r)===JSON.stringify({event:'C109',account:r.account,allowDayOnly:true})));
    assert.deepEqual(teamWrites,[]);
    await page.context().setOffline(false);
    await page.evaluate(()=>{
      const key='comike-together-v1', saved=JSON.parse(localStorage.getItem(key));
      const candidate={id:crypto.randomUUID(),x:'qa_carried',name:'繰越見本',day:0,hall:'',booth:'',inheritedFrom:'C108',shared:false,products:[],priority:'must'};
      saved.local.circles.push(candidate);
      localStorage.setItem(key,JSON.stringify(saved));
    });
    await page.reload();
    status=200;
    response={status:'found',placement:{day:1},source:'https://x.com/i/web/status/12345678902'};
    await search('@qa_carried');
    await confirm();
    assert.match(await page.locator('#rows').innerText(),/繰越見本/);
    assert.equal((await saved()).filter(c=>c.x==='qa_carried').length,1);
    assert.deepEqual(teamWrites,[]);
    await page.evaluate(()=>{
      const k='comike-together-v1',saved=JSON.parse(localStorage.getItem(k));
      delete saved.allCircles;
      const artist=saved.local.circles.find(c=>c.x==='fixture_profile');
      Object.assign(artist,{day:0,name:'テストサークル',artist:'テスト作家'});
      for(let i=0;i<60;i++) saved.local.circles.push({id:crypto.randomUUID(),name:'QA '+i,day:1+i%3,shared:false,products:[]});
      localStorage.setItem(k,JSON.stringify(saved));
    });
    await page.reload();
    await page.locator('#query').fill('@FIXTURE_PROFILE');
    assert.match(await entry.innerText(),/テストサークル/);
    assert.equal(await rows.locator('.circle-entry').count(),1);
    await page.locator('.circles-card [data-action=list-day]').click();
    await page.locator('#priority').selectOption('must');
    response={status:'missing'};
    await search('@fixture_profile');
    await confirm();
    assert.equal((await saved()).filter(c=>c.x==='fixture_profile').length,1);
    assert.equal(await page.locator('#priority').inputValue(),'all');
    await rowButton.click();
    assert.equal(await page.locator('dialog[open] [name=name]').inputValue(),'テストサークル');
    await page.locator('dialog[open] [data-action=close]').click();
    response={status:'found',circleName:'星の見本',placement:{day:1,hall:'东3',booth:'ア-63ab'},source:'https://x.com/i/web/status/987654321'};
    await search('@qa_pinned');
    for (const [key,value] of Object.entries({name:response.circleName,day:'1',hall:'东3',booth:'ア-63ab'})) {
      assert.equal(await preview.locator('[name='+key+']').inputValue(),value);
    }
    assert.equal(await preview.locator('.placement-result a').getAttribute('href'),response.source);
    await confirm();
    const pinned=(await saved()).find(c=>c.x==='qa_pinned');
    assert.equal(pinned.name,response.circleName);
    assert.equal(pinned.booth,response.placement.booth);
    assert.equal(pinned.shared,false);
    for(const [account,booth,hall] of [['qa_short','ス-14','东2'],['qa_unclear','A-12','']]) {
      response={status:'found',placement:{day:3,booth},source:'https://x.com/'+account};
      await search('@'+account);
      assert.equal(await preview.locator('[name=day]').inputValue(),'3');
      assert.equal(await preview.locator('[name=hall]').inputValue(),hall);
      assert.equal(await preview.locator('[name=booth]').inputValue(),booth);
      await confirm();
      const added=(await saved()).find(c=>c.x===account);
      assert.deepEqual([added.day,added.hall,added.booth],[3,hall,booth]);
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': X add, dates, duplicates, daily lists, offline and limits passed');
  } finally { await browser.close(); }
}

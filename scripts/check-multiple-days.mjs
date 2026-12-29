// Verify per-day import, duplicate handling and account corrections with no provider access.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const image=await readFile(new URL('../web/hinata-64.png',import.meta.url));
const placements=[1,3].map(day=>({placement:{day,hall:day===1?'东1':'西',booth:day===1?'ア-14a':'め-57ab'},
  source:'https://x.com/i/web/status/10000'+day,circleName:'架空の庭'}));
const key='comike-together-v1';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    page.setDefaultTimeout(7000);
    const errors=[],queries=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://pbs.twimg.com/**',r=>r.fulfill({body:image,contentType:'image/png'}));
    await page.route('**/api/**',r=>{
      const path=new URL(r.request().url()).pathname;
      if(path==='/api/capabilities')return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true,ai:true}});
      if(path==='/api/personal/placement' && r.request().postDataJSON().account==='qa_compact') {
        const pairs=[{day:2,booth:'A-31ab'},{day:3,booth:'W-46ab'}];
        return r.fulfill({json:{status:'multiple',artist:'雲の標本',placements:pairs.map(placement=>({placement,source:'https://x.com/qa_compact'}))}});
      }
      if(path==='/api/personal/placement')return r.fulfill({json:{status:'multiple',artist:'空色',placements}});
      if(path!=='/api/personal/artwork'){errors.push(path);return r.abort();}
      const query=r.request().postDataJSON();
      queries.push(query);
      if (query.account==='qa_pond') {
        const placement={day:2,hall:'东',booth:'ア-26ab'},source='https://x.com/i/web/status/901002';
        return r.fulfill({json:{account:query.account,artist:'見本',circleName:'架空×NOTE',placement,placementSource:source,
          menuPlacement:placement,menuDay:2,source,menuArt:{url:'https://pbs.twimg.com/media/front.jpg',pages:['https://pbs.twimg.com/media/back.jpg']},
          items:[{name:'見本誌',price:3000,kind:'single'}]}});
      }
      if (query.account==='qa_garden') {
        if (!query.refreshCircle && !query.retryMenu) return r.fulfill({json:{account:query.account,matchStatus:'noPost'}});
        const last=!!query.retryMenu;
        const {placement,source}=placements[last?1:0];
        return r.fulfill({json:{account:query.account,artist:'空色',placement,placementSource:source,source,menuDay:placement.day,
          placements,menuArt:{url:'https://pbs.twimg.com/media/day'+placement.day+'.png'},
          items:[{name:'限定本'+placement.day,kind:'single',price:200}],
          otherMenus:last?[]:[{day:3,source:placements[1].source,menuPlacement:placements[1].placement,
            menuArt:{url:'https://pbs.twimg.com/media/day3.png'}}]}});
      }
      const wrong=query.account==='qa_wrong';
      const entry=placements[wrong?0:1];
      return r.fulfill({json:{account:wrong?'qa_wrong':'qa_garden',artist:wrong?'山吹':'空色',circleName:wrong?'別の庭':'架空の庭',
        placement:entry.placement,placementSource:entry.source,source:entry.source,menuDay:entry.placement.day,
        menuArt:{url:'https://pbs.twimg.com/media/item'+entry.placement.day+'.png'},
        items:[{name:wrong?'別の本':'架空本'+entry.placement.day,price:500,kind:'single'}]}});
    });
    const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).local.circles,key);
    const go=()=>page.goto(origin+'/?event=C109&lang=en');
    const reloadOnline=async()=>{
      await page.reload();
      await page.locator('.sync-state span').filter({hasText:'Saved on this device'}).waitFor();
    };
    await go();
    for (let i=0;i<2;i++) {
      await page.locator('.edition-circle-tools [data-action=x-discover]').click();
      await page.locator('[name=account]').fill('@QA_Compact');
      await page.locator('[data-form=x-discover] [type=submit]').click();
      const review=page.locator('[data-form=x-discover-confirm]');
      if (!i) {
        const name=review.locator('[name=name]'), before=await name.inputValue();
        await name.fill('@qa_pond');
        await review.locator('[type=submit]').click();
        await review.locator('.form-error').filter({hasText:'go back to search'}).waitFor();
        await name.fill(before);
      }
      assert.equal(await review.locator('[name=hall]').inputValue(),'东7');
      assert.equal(await review.locator('[name=also-3]').isChecked(),true);
      await review.locator('[type=submit]').click();
      await page.locator('#dialog').waitFor({state:'hidden'});
      assert.deepEqual((await saved()).map(c=>[c.day,c.hall,c.booth]),[[2,'东7','A-31ab'],[3,'东7','W-46ab']]);
    }
    await page.addInitScript(key=>{
      if (sessionStorage.getItem('resetOnce')) return;
      sessionStorage.setItem('resetOnce','yes');
      localStorage.removeItem(key);
    },key);
    await go();
    for(let i=0;i<2;i++){
      await page.locator('.edition-circle-tools [data-action=x-discover]').click();
      await page.locator('[name=account]').fill('@qa_garden');
      await page.locator('[data-form=x-discover] [type=submit]').click();
      const preview=page.locator('[data-form=x-discover-confirm]');
      assert.equal(await preview.locator('[name=also-3]').isChecked(),true);
      await preview.locator('[type=submit]').click();
      await page.locator('#dialog').waitFor({state:'hidden'});
      assert.deepEqual((await saved()).map(c=>[c.day,c.booth]),[[1,'ア-14a'],[3,'め-57ab']]);
    }
    await page.addInitScript(key=>{
      if (sessionStorage.getItem('prepared')) return;
      sessionStorage.setItem('prepared','yes');
      const state=JSON.parse(localStorage.getItem(key));
      const c=state.local.circles[1];
      Object.assign(c,{booth:'め-57a',x:'qa_wrong',products:[{name:'既刊',id:'item',qty:2,price:300,kind:'single'}],memo:'private'});
      for(const row of state.local.circles)row.mediaNextAt=Date.now()+86400000;
      state.local.circles=[c];
      state.day=3;
      localStorage.setItem(key,JSON.stringify(state));
    },key);
    await reloadOnline();
    await page.locator('#rows .circle-refresh[data-id="'+(await saved())[0].id+'"]').evaluate(el=>el.click());
    const apply=page.locator('#dialog [data-action=use-circle-update]');
    await apply.waitFor();
    assert.equal(await apply.innerText(),'Use account and import');
    assert.equal((await saved())[0].x,'qa_wrong');
    await apply.click();
    await page.locator('#dialog').waitFor({state:'hidden'});
    const [after]=await saved();
    assert.deepEqual([after.x,after.day,after.booth,after.memo],['qa_garden',3,'め-57a','private']);
    assert.deepEqual(after.products.map(p=>[p.name,p.qty]),[['既刊',2],['架空本3',0]]);
    assert.equal(after.menuSource,placements[1].source);
    await page.locator('.circle-refresh').first().evaluate(el=>el.click());
    await page.locator('#dialog .batch-results p').first().waitFor();
    assert.ok(queries.some(q=>q.retryMenu && q.source===placements[1].source));
    const [refreshed]=await saved();
    assert.ok(refreshed.products.some(p=>p.name==='限定本3'));
    assert.ok(!refreshed.products.some(p=>p.name==='限定本1'));
    assert.ok(queries.some(q=>q.circleName==='架空の庭' && !q.account));
    assert.ok(queries.every(q=>!('day' in q || 'booth' in q || 'memo' in q)));
    page.setDefaultTimeout(18000);
    const sharedSource='https://x.com/i/web/status/998877';
    const menuArt={url:'https://pbs.twimg.com/media/common.png'};
    const sharedPlaces=placements.map(({placement})=>({placement,source:'https://x.com/qa_calendar'}));
    await page.route('**/api/personal/artwork',r=>{
      const query=r.request().postDataJSON();
      assert.equal(query.account,'qa_calendar');
      queries.push(query);
      return r.fulfill({json:{account:query.account,placement:sharedPlaces[0].placement,
        placementSource:sharedPlaces[0].source,placements:sharedPlaces,menuPlacement:{day:1},
        circleName:'架空の庭',artist:'空色',accountCover:{url:'https://pbs.twimg.com/profile_images/1234/test_normal.jpg'},
        menuArt,source:sharedSource,menuDay:1,otherMenus:[{day:3,source:sharedSource,menuPlacement:{day:3},menuArt}],
        items:[{name:'共通本',kind:'single',price:500,art:{...menuArt,box:[0,0,400,400]}},{name:'カード',kind:'single',price:800,days:[3],art:{...menuArt,box:[500,0,400,400]}}]}});
    });
    for(const [day,booth,expected] of [[1,'ア-14a',['共通本']],[1,'ア-45b',['共通本']],[3,'め-57ab',['共通本','カード']]]) {
      await page.evaluate(({key,day,booth})=>{
        const state=JSON.parse(localStorage.getItem(key));
        state.local.circles=[{name:'@qa_calendar',id:'shared-'+day+'-'+booth,day,booth,hall:day===1?'东1':'西',x:'qa_calendar',products:[],
          artworkSync:{event:'C109',account:'qa_calendar',menuTitles:2,menu:true,profile:true,cover:true,
            swipe:true,multipleDays:true,identity:true,allocations:true,through:Date.now()-600000}}];
        state.day=day;
        localStorage.setItem(key,JSON.stringify(state));
      },{key,day,booth});
      queries.length=0;
      await reloadOnline();
      const id='shared-'+day+'-'+booth;
      await page.waitForFunction(id=>{
        const button=document.querySelector('#rows .circle-refresh[data-id="'+id+'"]');
        if (!button) return false;
        button.click();
        return true;
      },id);
      await page.locator('#dialog .batch-results p').first().waitFor();
      await page.locator('#dialog [data-action=batch-stop]').waitFor({state:'hidden'});
      const rows=await saved(), current=rows.find(c=>c.id===id);
      assert.equal(current.menuSource,sharedSource);
      assert.equal(current.booth,booth);
      assert.deepEqual(current.products.map(p=>p.name),expected);
      assert.equal(queries[0].after,undefined);
      assert.equal(queries.length,1);
      if (booth==='ア-14a') {
        const third=rows.find(c=>c.day===3);
        assert.deepEqual(third.products.map(p=>p.name),['共通本','カード']);
        assert.equal(third.name,'架空の庭');
        assert.equal(third.artist,'空色');
        assert.equal(third.avatarCover,true);
      }
    }
    // Upgrade a saved entry with a menu but no profile, without another lookup.
    await page.evaluate(async ({key,bytes})=>{
      const state=JSON.parse(localStorage.getItem(key));
      const third=state.local.circles.find(c=>c.day===3);
      const source={name:'架空の庭',artist:'空色',id:'prior-day',day:1,booth:'ア-14a',hall:'东1',x:'qa_calendar',
        products:[],avatarCover:true,recentCover:true,personalCover:{url:'https://pbs.twimg.com/profile_images/1234/test_normal.jpg'}};
      const target={...third,id:'missing-profile',name:'@qa_calendar',artist:'',personalCover:null,avatarCover:false};
      state.local.circles=[source,target];
      localStorage.setItem(key,JSON.stringify(state));
      await new Promise((resolve,reject)=>{
        const request=indexedDB.open('comitomo-artwork');
        request.onsuccess=()=>{
          const db=request.result,tx=db.transaction('art','readwrite');
          tx.objectStore('art').put({bytes:new Uint8Array(bytes).buffer,type:'image/png'},'circle:prior-day');
          tx.oncomplete=()=>{db.close();resolve();};
          tx.onabort=()=>reject(tx.error);
        };
      });
    },{key,bytes:[...image]});
    queries.length=0;
    await reloadOnline();
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).local.circles.find(c=>c.id==='missing-profile')?.avatarCover,key);
    const repaired=(await saved()).find(c=>c.id==='missing-profile');
    assert.equal(repaired.name,'架空の庭');
    assert.equal(repaired.artist,'空色');
    assert.equal(repaired.menuSource,sharedSource);
    assert.equal(repaired.products.length,2);
    await page.unroute('**/api/personal/artwork');
    assert.equal(queries.length,0);
    await page.evaluate(key=>{
      const state=JSON.parse(localStorage.getItem(key));
      state.local.circles=[{id:'pending',day:0,booth:'',hall:'',name:'@QA_Pond',x:'qa_pony',products:[],memo:'keep',
        artworkMatch:'noPost',artworkSync:{event:'C109',account:'qa_pony',through:new Date().toISOString()}}];
      state.allCircles=true;
      localStorage.setItem(key,JSON.stringify(state));
    },key);
    queries.length=0;
    await reloadOnline();
    const swipe=()=>page.waitForFunction(()=>{
      const button=document.querySelector('#rows .circle-refresh[data-id=pending]');
      if (!button) return false;
      button.click();
      return true;
    });
    await swipe();
    const choices=page.locator('#dialog [data-action=choose-update-account]');
    await choices.first().waitFor();
    assert.equal(await choices.count(),2);
    await page.locator('#dialog [data-action=close]').click();
    assert.equal((await saved())[0].x,'qa_pony');
    assert.equal(queries.length,0);
    await swipe();
    await page.locator('#dialog [data-action=choose-update-account][data-id=qa_pond]').click();
    await page.locator('#dialog .batch-results p').first().waitFor();
    await page.locator('#dialog [data-action=batch-stop]').waitFor({state:'hidden'});
    const [fixed]=await saved();
    assert.deepEqual(queries.map(q=>q.account),['qa_pond']);
    assert.equal(queries[0].after,undefined);
    assert.deepEqual([fixed.x,fixed.name,fixed.day,fixed.hall,fixed.booth,fixed.memo],['qa_pond','架空×NOTE',2,'东1','ア-26ab','keep']);
    assert.equal(fixed.menuArt.pages.length,1);
    assert.equal(fixed.products[0].price,3000);
    assert.deepEqual(errors,[]);
    console.log(engine.name(), 'multiple dates, deduplication and account correction PASS');
  } finally { await browser.close(); }
}

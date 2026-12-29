// Import actions are explicit, one-shot and local to the active planner.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const image=await readFile(new URL('../web/hinata-64.png',import.meta.url));
const large=await readFile(new URL('../web/hinata-512.png',import.meta.url));
const origin='http://127.0.0.1:'+process.env.COMIKE_PORT;
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
    await page.clock.setFixedTime(new Date('2026-12-29T02:00Z'));
    page.setDefaultTimeout(6500);
    const calls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const photos=[];
    let upgraded=false,paid=true;
    await page.route('https://pbs.twimg.com/**',r=>{
      const name=new URL(r.request().url()).pathname.split('/').pop();
      photos.push(name);
      const hd=upgraded && (name==='sample.png' || name==='new_400x400.png');
      return r.fulfill({body:hd?large:image,contentType:'image/png'});
    });
    await page.route('**/api/**',async r=>{
      const path=new URL(r.request().url()).pathname;
      if (path==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid},x:true}});
      if (path==='/api/personal/placement') return r.fulfill({json:{status:'found',placement:{day:1,hall:'东1',booth:'ア-14a'},source:'https://x.com/qa_winter'}});
      if (path!=='/api/personal/artwork') { errors.push(path); return r.abort(); }
      const q=r.request().postDataJSON();
      calls.push(q);
      if (!q.account) return r.fulfill({json:{unresolved:true}});
      const initial=calls.length===1;
      if (q.account==='qa_legacy' || q.account==='qa_new') return r.fulfill({json:{account:q.account,through:1797777700000,
        ...(q.recentCover?{recentChecked:true,recentCover:true,avatarCover:true,
          cover:{url:'https://pbs.twimg.com/profile_images/12345/'+(q.account==='qa_new'?'new':'sample')+'_normal.png'}}:{noUpdates:true})}});
      return r.fulfill({json:{account:q.account,through:1797777700000,recentCover:initial,
        coverSource:'https://x.com/i/web/status/'+(initial?'91111':'92222'),
        cover:{url:'https://pbs.twimg.com/media/'+(initial?'temp':'cut')+'.png'}}});
    });
    const submit=name=>page.locator('[data-form='+name+'] [type=submit]').click();
    const click=name=>page.locator('.edition-circle-tools [data-action='+name+']').click();
    await page.goto(origin+'/?event=C109&lang=en');
    await click('x-discover');
    await page.locator('dialog [name=account]').fill('@qa_winter');
    await submit('x-discover');
    await page.locator('[data-form=x-discover-confirm]').waitFor();
    assert.equal(calls.length,0);
    await submit('x-discover-confirm');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles[0].recentCover);
    await page.locator('#rows .cover-tile img').first().waitFor();
    assert.equal(calls.length,1);
    assert.ok(calls[0].cover && calls[0].menu && calls[0].recentCover && calls[0].incremental);
    await click('import');
    await page.locator('dialog [name=file]').setInputFiles({name:'favorites.csv',mimeType:'text/csv',
      buffer:Buffer.from('2日目 東2 ア-49a 風の庭\n3日目 西2 さ-31a 虹の庭')});
    await submit('catalog');
    assert.match(await page.locator('[data-form=catalog-confirm]').innerText(),/new entries/);
    assert.equal(calls.length,1);
    await submit('catalog-confirm');
    await page.waitForFunction(()=>{
      const rows=JSON.parse(localStorage.getItem('comike-together-v1')).local.circles;
      return rows.length===3 && rows.every(c=>c.artworkCheckedAt) && rows[0].recentCover;
    });
    assert.equal(calls.length,3);
    const update=page.locator('.edition-circle-tools [data-action=batch-open]');
    assert.equal(await update.count(),1);
    assert.equal(await update.getAttribute('aria-busy'),'false');
    assert.ok(await update.evaluate(b=>b===b.parentElement.firstElementChild &&
      b.offsetHeight>=56 && b.offsetWidth>=b.parentElement.clientWidth-1 && b.scrollWidth<=b.clientWidth));
    assert.equal(await update.getByText(/auto-crop items/).count(),1);
    assert.equal(calls[0].trigger,'added');
    assert.ok(calls.slice(1).every(q=>q.trigger==='csv'));
    await click('import');
    await page.locator('dialog [name=file]').setInputFiles({name:'favorites.csv',mimeType:'text/csv',
      buffer:Buffer.from('2日目 東2 ア-49a 風の庭\n3日目 西2 さ-31a 虹の庭')});
    await submit('catalog');
    await submit('catalog-confirm');
    await page.waitForTimeout(400);
    assert.equal(calls.length,3);
    await click('batch-open');
    await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('comike-together-v1')).local.circles[0].recentCover);
    assert.equal(calls.filter(q=>q.account==='qa_winter').at(-1).after,1797777700000);
    assert.ok(calls.every(q=>q.manual && q.menu && !q.memo && !q.day && !q.booth));
    await page.waitForTimeout(500);
    const total=calls.length;
    await page.reload();
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(650);
    assert.equal(calls.length,total);
    await page.evaluate(()=>{
      const key='comike-together-v1',state=JSON.parse(localStorage.getItem(key));
      state.day=1;
      const c=state.local.circles[0];
      state.local.circles=[{...c,id:crypto.randomUUID(),x:'qa_legacy',personalCover:null,recentCover:false,
        artworkMatch:'noPost',artworkSync:{...c.artworkSync,account:'qa_legacy',recentCover:true}}];
      localStorage.setItem(key,JSON.stringify(state));
    });
    await page.reload();
    await click('batch-open');
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles[0].avatarCover);
    await page.locator('#rows .cover-tile img').first().waitFor();
    assert.equal(calls.at(-1).recentCover,true);
    assert.deepEqual(photos.slice(-3),['sample_400x400.png','sample.png','sample_normal.png']);
    await page.locator('#rows .cover-tile').first().click();
    await page.waitForFunction(()=>document.querySelector('#cover-preview img')?.naturalWidth===64);
    assert.ok((await page.locator('#cover-preview img').boundingBox()).width<=65);
    await page.keyboard.press('Escape');
    upgraded=true;
    const before=calls.length;
    photos.length=0;
    await page.reload();
    await page.locator('#rows .cover-tile img').first().scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('#rows .cover-tile img')?.naturalWidth===512);
    assert.deepEqual(photos,['sample_400x400.png','sample.png']);
    await page.locator('#rows .cover-tile').first().click();
    await page.waitForFunction(()=>document.querySelector('#cover-preview img')?.naturalWidth===512);
    await page.keyboard.press('Escape');
    await page.reload();
    await page.locator('#rows .cover-tile img').first().scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('#rows .cover-tile img')?.naturalWidth===512);
    assert.equal(photos.length,2);
    assert.equal(calls.length,before);
    await page.waitForTimeout(500);
    await page.reload();
    await click('batch-open');
    await page.waitForTimeout(500);
    assert.equal(calls.filter(q=>q.account==='qa_legacy').length,2);
    assert.equal(calls.at(-1).recentCover,undefined);
    await page.evaluate(()=>{
      const key='comike-together-v1',state=JSON.parse(localStorage.getItem(key));
      state.local.circles=[{id:crypto.randomUUID(),day:1,booth:'ア-14b',hall:'东1',x:'qa_new',name:'Sample',products:[]}];
      localStorage.setItem(key,JSON.stringify(state));
    });
    await page.reload();
    await click('batch-open');
    await page.locator('#rows .cover-tile img').first().scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('#rows .cover-tile img')?.naturalWidth===512);
    assert.deepEqual(photos.slice(2),['new_400x400.png']);
    // A saved avatar on another day is never rendered. Refresh it using
    // only the CDN, including when the account cannot make paid lookups.
    paid=false;
    const count=calls.length;
    await page.evaluate(async()=>{
      const key='comike-together-v1',state=JSON.parse(localStorage.getItem(key));
      const other={...state.local.circles[0],id:crypto.randomUUID(),day:3,x:'qa_hidden',
        personalCover:{url:'https://pbs.twimg.com/profile_images/333/sample_normal.png'}};
      const {saveArtwork}=await import('./artwork.js');
      await saveArtwork('circle',other.id,await (await fetch('./hinata-64.png')).blob());
      state.local.circles.push(other);
      state.day=1;
      state.allCircles=false;
      localStorage.setItem(key,JSON.stringify(state));
    });
    photos.length=0;
    await page.reload();
    await page.locator('#rows .cover-tile img').first().scrollIntoViewIfNeeded();
    assert.equal(await page.locator('#rows .cover-tile').count(),1);
    assert.deepEqual(photos,[]);
    const savedWidth=async expected=>{
      let width;
      for (let i=0;i<60;i++) {
        width=await page.evaluate(async()=>{
          const {localArtworkBlob,openArtwork}=await import('./artwork.js');
          const c=JSON.parse(localStorage.getItem('comike-together-v1')).local.circles[1];
          const blob=localArtworkBlob('circle',c.id);
          if (!blob) return 0;
          const decoded=await openArtwork(blob);
          try { return decoded.width; } finally { decoded.close(); }
        });
        if (width===expected) return;
        await page.waitForTimeout(60);
      }
      assert.equal(width,expected);
    };
    await savedWidth(64);
    await click('batch-open');
    await savedWidth(512);
    await page.reload();
    await savedWidth(512);
    await click('batch-open');
    await page.waitForTimeout(300);
    assert.deepEqual(photos,['sample_400x400.png','sample.png']);
    assert.equal(calls.length,count);
    // Resume a saved queue after day one, keeping only the later visit for a shared account.
    paid=true;
    await page.clock.setFixedTime(new Date('2026-12-29T07:00Z'));
    await page.evaluate(()=>{
      const key='comike-together-v1',state=JSON.parse(localStorage.getItem(key));
      const entry=(x,day)=>({id:crypto.randomUUID(),day,x,name:x,hall:'东1',booth:'ア-14a',products:[]});
      const circles=[entry('qa_past',1),entry('qa_both',1),entry('qa_both',3),entry('qa_future',2)];
      state.local.circles=circles;
      state.local.mediaBatch={ids:circles.map(c=>c.id),total:4};
      state.local.mediaFailedIds=[circles[0].id];
      localStorage.setItem(key,JSON.stringify(state));
    });
    calls.length=0;
    await page.reload();
    await click('batch-open');
    await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('comike-together-v1')).local.mediaBatch);
    assert.deepEqual(calls.map(c=>c.account).sort(),['qa_both','qa_future']);
    const visits=await page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles);
    assert.deepEqual(visits.filter(c=>c.artworkCheckedAt).map(c=>c.day).sort(),[2,3]);
    await page.clock.setFixedTime(new Date('2026-12-31T07:00Z'));
    await click('batch-open');
    await page.getByText(/All listed visits have ended/).first().waitFor();
    assert.equal(calls.length,2);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'single X import, all-day CSV, temporary cover upgrade and reload PASS');
  } finally { await browser.close(); }
}

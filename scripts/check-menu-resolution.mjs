// Offline fixture. Start the local dev server and point COMIKE_TEST_ORIGIN at it.
import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const source='https://pbs.twimg.com/media/mock-sheet.png';
const full='https://pbs.twimg.com/media/mock-sheet?format=png&name=orig';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    page.setDefaultTimeout(6500);
    const requests=[],errors=[],writes=[];
    page.on('pageerror',e=>errors.push(e.message));
    let offline=false,small=false;
    const bytes=Buffer.from(await page.evaluate(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=2400; canvas.height=3200;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#f4ebe4'; ctx.fillRect(0,0,2400,3200);
      for (const [i,tone] of ['#a12230','#26469d','#ecdacf','#d5dfef'].entries()) {
        ctx.fillStyle=tone; ctx.fillRect(i*240,0,240,3200);
        ctx.fillStyle='#fafafa'; ctx.fillRect(i*240+25,38,190,16);
      }
      return canvas.toDataURL().split(',')[1];
    }),'base64');
    const tiny=Buffer.from(await page.evaluate(()=>{
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      ctx.fillStyle='#386459';ctx.fillRect(0,0,300,150);
      ctx.fillStyle='#e5eee6';ctx.fillRect(40,24,220,102);
      return canvas.toDataURL().split(',')[1];
    }),'base64');
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url());
      if (url.hostname==='pbs.twimg.com') {
        requests.push(url.href);
        return offline?r.abort():r.fulfill({body:small?tiny:bytes,contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'}});
      }
      if (url.protocol==='blob:') return r.continue();
      if (url.origin!==origin) return r.abort();
      if (url.pathname==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:false},x:false}});
      if (r.request().method()!=='GET') {
        writes.push(url.pathname);
        return r.fulfill({status:503});
      }
      return r.continue();
    });
    await page.addInitScript(url=>{
      const key='comike-together-v1';
      if (localStorage.getItem(key)) return;
      const products=['月の標本 <test>','空色ノートと小さな星のポストカードセット'].map((name,i)=>({
        id:'p'+i,name,adult:i===0,price:500,qty:0,kind:'single',stock:'unknown',art:{url,width:600,height:800,box:[i*100,0,100,200]}
      }));
      const circles=[{id:'fixture',mediaDownloadRetryAt:Date.now()+60000,name:'Sample studio',day:1,hall:'東1',booth:'ア-01a',priority:'want',menuArt:{url},products}];
      localStorage.setItem(key,JSON.stringify({day:1,local:{name:'QA',activeDays:[1,2,3],circles,notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]}}));
    },source);
    await page.goto(origin+'/?event=C109&lang=zh');
    const dialog=page.locator('dialog[open]');
    const openMedia=async()=>{
      await page.locator('#rows [data-action=circle-open]').first().click();
      await dialog.locator('[data-action=circle-media]').click();
    };
    const close=()=>dialog.locator('[data-action=close]').click();
    const saved=()=>page.evaluate(async()=>{
      const {localArtwork}=await import('./artwork.js');
      return [localArtwork('menu','fixture'),localArtwork('product','p0'),localArtwork('product','p1')];
    });
    await openMedia();
    await dialog.locator('[data-action=media-retry]').evaluate(button=>{button.click();button.click();});
    await dialog.locator('.menu-sheet img').waitFor();
    assert.deepEqual(requests,[full]);
    const before=await saved();
    assert.ok(before.every(Boolean));
    assert.equal(await dialog.locator('.menu-sheet img').evaluate(async img=>{await img.decode();return img.naturalWidth;}),2400);
    assert.equal(await page.evaluate(async ()=>(await import('./artwork.js')).localArtworkBlob('menu','fixture').size),bytes.length);
    const refresh=async()=>{
      await dialog.locator('.recrop-options summary').click();
      const form=dialog.locator('[data-form=recrop-menu]');
      assert.match(await form.innerText(),/<test>/);
      await form.locator('[name=recrop-p1]').uncheck();
      await form.locator('[type=submit]').click();
    };
    await refresh();
    await dialog.locator('.recrop-options:not([open])').waitFor();
    const after=await saved();
    assert.notEqual(before[0],after[0]);
    assert.notEqual(before[1],after[1]);
    assert.equal(before[2],after[2]);
    assert.deepEqual(requests,[full,full]);
    assert.deepEqual(writes,[]);
    small=true;
    await refresh();
    await dialog.locator('[data-form=recrop-menu] .form-error').waitFor();
    assert.deepEqual(await saved(),after);
    await close();
    await openMedia();
    offline=true;
    await refresh();
    await dialog.locator('[data-form=recrop-menu] .form-error').waitFor();
    assert.deepEqual(await saved(),after);
    assert.deepEqual(writes,['/api/personal/photo']);
    await close();
    // Remove one crop only. Recover it offline directly from the stored menu.
    await page.evaluate(async ()=>(await import('./artwork.js')).saveArtwork('product','p1',null));
    await openMedia();
    await dialog.locator('[data-action=media-retry]').click();
    await dialog.locator('[data-action=media-retry]').waitFor({state:'detached'});
    assert.ok((await saved())[2]);
    await close();
    // Simulate an older installation with the sheet but no crop for a flagged item.
    await page.evaluate(async ()=>(await import('./artwork.js')).saveArtwork('product','p0',null));
    await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{get:()=>sessionStorage.getItem('qa-online')==='1'}));
    await page.reload();
    const tiles=page.locator('#rows button.gallery-image');
    await tiles.first().locator('img').waitFor();
    assert.ok((await saved())[1]);
    assert.equal(await tiles.count(),2);
    assert.equal(await page.locator('#rows .gallery-price .pill').filter({hasText:'18+'}).count(),1);
    for (const width of [320,768,390]) {
      await page.setViewportSize({width,height:844});
      for (const tile of await tiles.all()) {
        await tile.scrollIntoViewIfNeeded();

        assert.deepEqual(await tile.evaluate(async el=>{
          const img=el.querySelector('img');
          await img.decode();
          return [el.offsetWidth,el.offsetHeight,img.width,img.height,img.naturalWidth,img.naturalHeight,el.closest('article').scrollWidth<=el.closest('article').clientWidth];
        }),[56,62,56,62,240,640,true]);
      }
    }
    if (process.env.TEST_RESULTS) await page.locator('.own-gallery').first().screenshot({path:process.env.TEST_RESULTS+'/'+engine.name()+'-items.png'});
    await tiles.first().click();
    const preview=dialog.locator('.gallery-art-preview img');
    await preview.waitFor();
    assert.ok(await preview.evaluate(async img=>{await img.decode();return img.naturalHeight===640 && img.height>200 && img.width<=window.innerWidth;}));
    await close();
    await page.evaluate(()=>{
      const key='comike-together-v1',data=JSON.parse(localStorage.getItem(key));
      const [circle]=data.local.circles;
      circle.products.push({...circle.products[0],id:'no-box',name:'Sample print',art:{url:circle.menuArt.url}},
        {...circle.products[0],id:'unrelated',name:'Separate print',art:{url:'https://pbs.twimg.com/media/other.png'}});
      localStorage.setItem(key,JSON.stringify(data));
    });
    await page.reload();
    const checkSheet=async (id,width)=>{
      const tile=page.locator('#rows [data-plan-product="'+id+'"] .gallery-sheet');
      const image=tile.locator('img');
      await image.scrollIntoViewIfNeeded();
      await page.waitForFunction(({id,width})=>document.querySelector('#rows [data-plan-product="'+id+'"] .gallery-sheet img')?.naturalWidth===width,{id,width});
      assert.deepEqual(await image.evaluate(img=>[img.width,img.height,getComputedStyle(img).objectFit]),[56,62,'contain']);
      const src=await image.getAttribute('src');
      assert.match(src,/^blob:/);
      await tile.click();
      assert.equal(await dialog.locator('.menu-sheet img').getAttribute('src'),src);
      return src;
    };
    const firstSheet=await checkSheet('no-box',2400);
    assert.equal(firstSheet,(await saved())[0]);
    assert.equal(await page.locator('#rows [data-plan-product=unrelated] button.gallery-image').count(),0);
    assert.deepEqual(writes,['/api/personal/photo']);
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[full,full,full,full]);
    console.log(engine.name()+': original bytes, shared decode, selective recrop, failed download, reload, 18+ offline recovery, preview and fallback passed');
    await close();
    // A v94 install already has page one and all crops, but no second sheet.
    const second='https://pbs.twimg.com/media/second.png';
    await page.evaluate(url=>{
      const key='comike-together-v1',data=JSON.parse(localStorage.getItem(key));
      const [circle]=data.local.circles;
      delete circle.mediaDownloadRetryAt;
      circle.mediaNextAt=Date.now()+60000;
      circle.menuSource='https://x.com/i/web/status/1234567';
      const [one,two]=circle.products;
      one.source=two.source=circle.menuSource;
      two.art.url=url;
      circle.products=[one,two,{...two,id:'second-no-box',name:'Sample card',art:{url}}];
      localStorage.setItem(key,JSON.stringify(data));
    },second);
    await page.reload();
    await openMedia();
    const sheets=dialog.locator('.menu-pages .menu-sheet img');
    await sheets.first().waitFor();
    assert.deepEqual(await dialog.locator('.menu-pages figcaption').allTextContents(),['1 / 2','2 / 2']);
    assert.equal(await sheets.count(),1);
    offline=false;
    small=true;
    await page.evaluate(()=>{sessionStorage.setItem('qa-online','1');window.dispatchEvent(new Event('online'));});
    await sheets.nth(1).waitFor();
    await page.evaluate(()=>sessionStorage.removeItem('qa-online'));
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.deepEqual(requests.slice(4),['https://pbs.twimg.com/media/second?format=png&name=orig']);
    assert.deepEqual(await sheets.evaluateAll(list=>Promise.all(list.map(async img=>{
      img.loading='eager';await img.decode();
      return [img.naturalWidth,img.closest('a').href===img.src];
    }))),[[2400,true],[300,true]]);
    if (process.env.TEST_RESULTS) await dialog.locator('.menu-pages').screenshot({path:process.env.TEST_RESULTS+'/'+engine.name()+'-pages.png'});
    await close();
    offline=true;
    await page.evaluate(async ()=>(await import('./artwork.js')).saveArtwork('product','p1',null));
    await page.reload();
    const recovered=page.locator('#rows [data-plan-product=p1] .gallery-image img');
    await recovered.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('#rows [data-plan-product=p1] .gallery-image img')?.naturalWidth>0);
    assert.deepEqual(await recovered.evaluate(img=>[img.naturalWidth,img.naturalHeight]),[30,30]);
    if (process.env.TEST_RESULTS) await page.locator('.own-gallery').first().screenshot({path:process.env.TEST_RESULTS+'/'+engine.name()+'-fallback.png'});
    const secondSheet=await checkSheet('second-no-box',300);
    await close();
    await openMedia();
    await sheets.nth(1).waitFor();
    assert.equal(await sheets.nth(1).getAttribute('src'),secondSheet);
    assert.equal(await sheets.count(),2);
    await close();
    const card=page.locator('#rows [data-plan-product=p0]');
    const qty=card.locator('.plan-qty input');
    await card.locator('[data-delta="1"]').click();
    assert.equal(await qty.inputValue(),'1');
    await card.locator('[data-delta="-1"]').click();
    assert.equal(await qty.inputValue(),'0');
    assert.ok(await card.evaluate(el=>{
      const controls=el.querySelector('.plan-qty');
      return controls.offsetHeight<=36 && controls.offsetWidth<=112 && parseFloat(getComputedStyle(el.querySelector('strong')).fontSize)<13.5;
    }));
    assert.equal(requests.length,5);
    assert.deepEqual(writes,['/api/personal/photo']);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': legacy second page, offline restore, page-specific crop, compact quantity controls passed');
  } finally { await browser.close(); }
}

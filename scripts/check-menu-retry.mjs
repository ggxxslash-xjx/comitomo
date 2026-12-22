// Offline regression for saved menu sheets without items. No provider credentials.
import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin=process.env.COMIKE_TEST_ORIGIN || 'http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const source='https://x.com/i/web/status/778899', url='https://pbs.twimg.com/media/mock_menu.png';
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    page.setDefaultTimeout(5500);
    const calls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(({source,url})=>{
      const circles=[{id:'fixture',day:1,hall:'东1',booth:'ア-01a',products:[],name:'青空工房',x:'mock_shop',
        menuSource:source,menuArt:{url},analysisPending:true,analysisIssue:'daily',analysisRetryAt:Date.now()+86400000,mediaNextAt:Date.now()+86400000,mediaDownloadRetryAt:Date.now()+86400000}];
      const local={circles,name:'QA',activeDays:[1,2,3],notices:[],checks:{},claims:{},tickets:{},starts:{},completed:[],currentSpot:{},visited:{},shortfalls:[]};
      localStorage.setItem('comike-together-v1',JSON.stringify({day:1,local,token:''}));
    },{source,url});
    const image=Buffer.from(await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=400;canvas.height=600;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#215284';ctx.fillRect(0,0,200,300);
      return canvas.toDataURL().split(',')[1];
    }),'base64');
    let finish;
    const ready=new Promise(resolve=>{finish=resolve;});
    await page.route('**/*',async r=>{
      const target=new URL(r.request().url());
      if (target.hostname==='pbs.twimg.com') return r.fulfill({body:image,contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'}});
      if (target.protocol==='blob:') return r.continue();
      if (target.origin!==origin) return r.abort();
      if (target.pathname==='/api/capabilities') return r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true,ai:true,unlimitedMenuAnalysis:true}});
      if (target.pathname==='/api/personal/artwork') {
        calls.push(r.request().postDataJSON());
        const base={account:'mock_shop',source,menuArt:{url}};
        if (calls.length===1) return r.fulfill({json:{...base,analysisPending:true,analysisIssue:'timeout'}});
        await ready;
        return r.fulfill({json:{...base,items:[{name:'架空本',price:500,kind:'single',art:{url,box:[0,0,500,500]}}]}});
      }
      if (target.pathname.startsWith('/api/')) return r.fulfill({json:{}});
      return r.continue();
    });
    await page.goto(origin+'/?event=C109&lang=zh');
    await page.locator('#rows .media-outcome').filter({hasText:'现在可以重试识别'}).waitFor();
    assert.equal(calls.length,0);
    const dialog=page.locator('dialog[open]');
    const open=async()=>{
      await page.locator('#rows [data-action=circle-open]').first().click();
      await dialog.locator('[data-action=circle-media]').click();
    };
    const close=()=>dialog.locator('[data-action=close]').click();
    await open();
    await dialog.locator('[data-action=refresh-menu]').click();
    await dialog.getByText(/单品识别超时/).waitFor();
    await close();
    await page.locator('#rows .media-outcome').filter({hasText:'单品识别超时'}).waitFor();
    const fallback=page.locator('#rows .circle-title .empty-cover');
    assert.equal(await fallback.textContent(),'青');
    assert.deepEqual(await page.evaluate(async()=>{
      const {circleInitial}=await import('./artwork.js');
      return ['  星の森','👩‍🎨 Studio','𠮷田','<Sample>',''].map(circleInitial);
    }),['星','👩‍🎨','𠮷','<','']);
    assert.equal(await page.locator('#rows .circle-title [data-action=cover-preview]').count(),0);
    await open();
    await dialog.locator('.menu-pages img').waitFor();
    assert.equal(await dialog.locator('.artwork-editor .detail-cover').count(),0);
    assert.equal(await dialog.locator('.artwork-editor .empty-cover').textContent(),'青');
    assert.doesNotMatch(await dialog.innerText(),/gpt/i);
    await dialog.getByRole('button',{name:'重新识别单品',exact:true}).click();
    await dialog.getByText(/正在核对 X 原帖/).waitFor();
    finish();
    await dialog.getByText(/已识别 1 件商品/).waitFor();
    await dialog.locator('.x-preview-item').getByText('架空本').waitFor();
    await dialog.locator('.x-preview-item [data-action=cover-preview]').click();
    await page.locator('#cover-preview[open] img').waitFor();
    await page.locator('#cover-preview button').click();
    await close();
    await page.locator('#rows .own-gallery').getByText('架空本').waitFor();
    assert.equal(await page.locator('#rows .media-outcome').count(),0);
    assert.equal(await page.locator('#rows .circle-title img').count(),0);
    assert.equal(await fallback.textContent(),'青');
    assert.equal(await page.evaluate(async()=>{
      const {sheetThumbnailer}=await import('./day-export.js');
      return sheetThumbnailer(false)('circle',['fixture'],['fixture']);
    }),'');
    assert.equal(calls.length,2);
    assert.deepEqual(calls[1],{event:'C109',account:'mock_shop',source,menu:true,retryMenu:true,refresh:true,manual:true});
    assert.ok(await page.evaluate(async()=>{
      const {localArtwork}=await import('./artwork.js');
      const c=JSON.parse(localStorage.getItem('comike-together-v1')).local.circles[0];
      return !c.analysisPending && !c.analysisIssue && localArtwork('menu',c.id) && localArtwork('product',c.products[0].id);
    }));
    assert.doesNotMatch(await page.locator('body').innerText(),/gpt/i);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': saved sheet, timeout, retry, item crop and immediate list redraw passed');
  } finally { await browser.close(); }
}

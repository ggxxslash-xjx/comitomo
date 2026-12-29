// Drive the image failure, retry, and cancellation controls from an empty browser.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {circles} from './replay/server.mjs';
import {act,dlg,day,close,importCircles} from './replay/ui.mjs';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
const image=await readFile(new URL('../web/hinata-64.png',import.meta.url));
const artists=circles.filter(c=>['fixture_04','fixture_23'].includes(c.x));
for(const engine of [webkit,chromium]){
  const browser=await engine.launch(),p=await browser.newPage({serviceWorkers:'block'});
  try{
    await p.clock.setFixedTime(new Date('2026-08-15T02:00Z'));
    p.setDefaultTimeout(12000);
    const errors=[],lookups=[];
    p.on('pageerror',e=>errors.push(e.message));
    let online=false,releaseRefresh;
    const imageResponse=()=>online?{contentType:'image/png',body:image}:{status:503,body:''};
    await p.route('https://pbs.twimg.com/media/**',r=>r.fulfill({...imageResponse(),headers:{'Access-Control-Allow-Origin':'*'}}));
    await p.route('**/api/personal/photo',r=>r.fulfill(imageResponse()));
    await p.route('**/api/capabilities',r=>r.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}}));
    await p.route('**/api/personal/artwork',async r=>{
      const query=r.request().postDataJSON(),account=query.account;
      lookups.push(query);
      if(query.refresh)await new Promise(resolve=>{releaseRefresh=resolve;});
      const url='https://pbs.twimg.com/media/'+account+'.png';
      const item = {
        name: 'Sample print',
        kind: 'single',
        price: 500,
        art: {url, width: 64, height: 64, box: [0, 0, 500, 250]}
      };
      return r.fulfill({json: {
        account,
        cover: {url},
        menuArt: {url},
        source: 'https://x.com/' + account + '/status/80000000101',
        items: [item]
      }});
    });
    await p.goto(origin+'/?event=C108&lang=en');
    await importCircles(p,artists);
    // CSV import starts the first check automatically.
    await p.waitForFunction(()=>{
      const rows=JSON.parse(localStorage.getItem('comike-together-v1:C108'))?.local.circles;
      return rows?.length===2 && rows.every(c=>c.mediaDownloadRetryAt>0);
    });
    await day(p,1);
    const title=p.locator('#rows .circle-title').first();
    const initial=title.locator('.empty-cover');
    await initial.waitFor();
    assert.equal(await initial.textContent(),Array.from((await title.locator('b').textContent()).trim())[0]);
    const frameStyle=locator=>locator.evaluate(el=>{
      const css=getComputedStyle(el);
      return [css.width,css.height,css.backgroundColor,css.border,css.borderRadius,css.padding,css.boxSizing,css.overflow];
    });
    const frame=await frameStyle(initial);
    assert.equal(await title.locator('[data-action=cover-preview]').count(),0);
    await initial.click();await act(dlg(p),'circle-media').click();
    await act(dlg(p),'media-online').click();await dlg(p).locator('.menu-sheet').first().waitFor();
    online=true;await act(dlg(p),'media-retry').click();await act(dlg(p),'media-retry').waitFor({state:'detached'});
    await close(p);await act(p,'gallery-inventory').click();await act(dlg(p),'batch-recover').click();
    await dlg(p).getByText(/Checked 1\/1.*Finished checking/).waitFor();
    assert.match(await dlg(p).locator('.inventory').innerText(),/1 covers, 1 menus/);
    await close(p);await act(p,'gallery-inventory').click();
    assert.match(await dlg(p).locator('.inventory').innerText(),/2 covers, 2 menus/);
    assert.deepEqual(lookups.map(q=>q.account).sort(),artists.map(c=>c.x).sort());
    await close(p);
    for (const eventDay of [1, 2]) {
      await day(p, eventDay);
      const restored=title.locator('.cover-tile');
      await restored.locator('img').waitFor();
      assert.equal(await initial.count(),0);
      assert.deepEqual(await frameStyle(restored),frame,'the initial and image share the same frame');
      await restored.click();
      await p.locator('#cover-preview[open] img').waitFor();
      await p.locator('#cover-preview button').click();
      // A redraw can replace the image while WebKit is decoding the old node.
      const size = await p.waitForFunction(() => {
        const image = document.querySelector('#rows .gallery-image img[src^="blob:"]');
        return image?.complete && image.naturalWidth > 0 && [image.naturalWidth, image.naturalHeight];
      });
      assert.deepEqual(await size.jsonValue(), [32, 16]);
    }
    await day(p, 1);
    await act(p.locator('#rows'),'circle-open').click();await act(dlg(p),'circle-media').click();
    await Promise.all([p.waitForRequest(r=>r.url().endsWith('/api/personal/artwork') && r.postDataJSON().refresh),act(dlg(p),'refresh-menu').click()]);
    await act(dlg(p),'batch-stop').click();
    assert.equal(typeof releaseRefresh,'function');releaseRefresh();
    await dlg(p).getByText(/Stopped/).waitFor();await close(p);
    await act(p,'gallery-inventory').click();assert.match(await dlg(p).innerText(),/2 covers, 2 menus/);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+': recovered failed media from two days, retried one and then the batch without searching X, stopped a repeat search and kept both saved posters.');
  }finally{await browser.close();}
}

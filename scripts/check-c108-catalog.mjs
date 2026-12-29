// Run the catalog and media workflow with generated exhibitors and an isolated worker.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {circles,startReplay,menuId,stockItem} from './replay/server.mjs';
import {act,dlg,form,field,submit,nav,day,close,importCircles} from './replay/ui.mjs';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
for(const engine of [webkit,chromium]){
  const server=await startReplay(), browser=await engine.launch();
  const context=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:true,extraHTTPHeaders:{'x-replay-identity':'owner'},
    viewport:{width:1024,height:768},permissions:['geolocation'],geolocation:{latitude:35.63138,longitude:139.79762,accuracy:15}});
  const page=await context.newPage();page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(new Date('2026-08-15T03:00:00Z'));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.addInitScript(()=>{window.print=()=>{window.printedPlan=document.querySelector('#printed-day-plan')?.innerText;};});
  const fromList=async c=>{
    await nav(page,'circles');await day(page,c.day);await page.locator('#query').fill('@'+c.x);
    await act(page.locator('#rows'),'circle-open').click();
  };
  try {
    await page.goto(server.origin+'/?event=C108&lang=en');
    const artist=circles.find(c=>c.x==='fixture_05');
    await importCircles(page,[artist]);
    await fromList(artist);await act(dlg(page),'circle-media').click();
    const file=await readFile(new URL('../web/hinata-64.png',import.meta.url));
    await context.route('https://pbs.twimg.com/media/replay-cover.png**',r=>r.fulfill({contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'},body:file}));
    for(const name of ['cover','menu'])await field(page,name).setInputFiles({name:'local.png',mimeType:'image/png',buffer:file});
    await submit(page,'circle-media');await dlg(page).waitFor({state:'hidden'});
    await act(page.locator('#rows'),'cover-preview').click();
    const zoom=page.locator('#cover-preview[open]');
    await zoom.locator('img').evaluate(img=>img.decode());
    await zoom.locator('button').click();await act(page,'gallery-inventory').click();
    await dlg(page).getByText(artist.name,{exact:true}).waitFor();await close(page);
    await nav(page,'team');await act(page,'create').click();await field(page,'team').fill('Catalog QA');
    await field(page,'name').fill('Aoi');await submit(page,'create');await field(page,'code').waitFor();await close(page);
    await fromList(artist);await field(page,'shared').check();await submit(page,'circle');await close(page);
    const source='https://x.com/fixture_05/status/'+menuId;
    await fromList(artist);await act(dlg(page),'x-import').click();
    await field(page,'source').fill(source);await submit(page,'x-import');
    await form(page,'x-confirm').getByText('Sample Print',{exact:true}).locator('..').locator('..').locator('input').uncheck();
    await submit(page,'x-confirm');await close(page);
    await fromList(artist);await act(dlg(page),'product','new').click();
    const item='Sample Print';
    await field(page,'name').fill(item);await field(page,'price').fill('2900');
    await field(page,'product-art').setInputFiles({name:'local.png',mimeType:'image/png',buffer:file});
    await field(page,'source').fill(source);
    await field(page,'product-shared').check();await submit(page,'product');
    assert.match(await form(page,'product-conflict').innerText(),/3,000|3000/);
    await field(page,'use-price').check();await submit(page,'product-conflict');
    assert.match(await form(page,'circle').locator('..').innerText(),/3,000|3000/);await close(page);
    await fromList(artist);await act(dlg(page),'x-import').click();
    await field(page,'source').fill(source);await submit(page,'x-import');
    assert.match(await form(page,'x-confirm').innerText(),new RegExp(stockItem));await submit(page,'x-confirm');await close(page);
    assert.equal(server.replay.menuReads,1);assert.equal(server.replay.menuAnalyses,1);
    await act(page.locator('#rows'),'gallery-memo').click();await field(page,'memo').fill('local only');
    await submit(page,'gallery-memo');await close(page);assert.match(await page.locator('#rows').innerText(),/local only/);

    await fromList(artist);await act(dlg(page),'public-cover').click();
    await field(page,'source').fill(source);await submit(page,'public-cover');await form(page,'circle').waitFor();
    await act(dlg(page),'public-cover').click();await field(page,'source').fill('');await submit(page,'public-cover');
    await form(page,'circle').waitFor();assert.equal(server.replay.menuReads,2);await close(page);
    await nav(page,'route');await act(page,'support-report').click();await act(dlg(page),'support-gps').click();
    await page.waitForFunction(()=>document.querySelector('#dialog select[name=zone]')?.value==='东');
    await submit(page,'support-report');await dlg(page).waitFor({state:'hidden'});
    await act(page,'support-report').click();await act(dlg(page),'support-clear').click();await dlg(page).waitFor({state:'hidden'});
    await nav(page,'circles');
    const qty=page.locator('#rows .gallery-product').filter({hasText:item}).locator('[data-plan-change=qty]');
    await qty.fill('1');await qty.press('Tab');
    await nav(page,'team');
    await act(page,'profile').click();await field(page,'ticket1').selectOption('am');
    await submit(page,'profile');await dlg(page).waitFor({state:'hidden'});
    const teamStop=page.locator('.team-stop').filter({hasText:artist.name});
    for (const thumb of [teamStop.locator('.cover-tile'),teamStop.locator('.team-product').filter({hasText:item}).locator('.team-product-thumb')]) {
      const src=await thumb.locator('img').getAttribute('src');
      if (await thumb.evaluate(el=>el.classList.contains('cover-tile')) && src.startsWith('https:')) {
        assert.equal(src,'https://pbs.twimg.com/media/replay-cover.png');
      } else assert.match(src,/^(blob:|data:image\/)/);
      await thumb.scrollIntoViewIfNeeded();
      await thumb.locator('img').evaluate(img=>{ img.loading='eager';return img.decode(); });
      await thumb.click();
      assert.equal(await zoom.locator('img').getAttribute('src'),src);
      await zoom.locator('img').evaluate(img=>img.decode());
      await zoom.locator('button').click();
    }
    await nav(page,'route');await act(page,'outing-export').click();
    for (const selector of ['.sheet-cover','.sheet-thumb']) {
      const thumbnail=dlg(page).locator('.sheet-card').filter({hasText:item}).first().locator(selector).first();
      assert.match(await thumbnail.getAttribute('src'),/^data:image\/png;base64,/);
    }
    await act(dlg(page),'outing-print').click();
    await page.waitForFunction(()=>window.printedPlan);
    assert.match(await page.evaluate(()=>window.printedPlan),/Fixture Circle 05/);await close(page);
    await fromList(artist);await act(dlg(page),'outing-circle').click();
    await dlg(page).getByRole('button',{name:'Booth hours',exact:true}).click();await field(page,'status').selectOption('closes');
    await field(page,'time').fill('14:00');await field(page,'shared').check();await submit(page,'outing-edit');await close(page);
    await nav(page,'route');assert.match(await page.locator('.route-checklist').innerText(),/14:00/);
    await act(page,'visit').click();await act(dlg(page),'skip-confirm').click();assert.match(await page.locator('.route-checklist').innerText(),/Skipped stops/);
    await act(page,'visit').click();
    assert.equal(await page.locator('#start').count(),0);
    const settings=page.locator('.date-ticket [data-action=profile]');
    await settings.click();
    assert.equal(await dlg(page).locator('.entry-day').count(),2);
    await field(page,'start'+artist.day).selectOption('东7');
    await submit(page,'profile');
    await dlg(page).waitFor({state:'hidden'});
    assert.match(await settings.innerText(),/East Hall 7/);
    await page.locator('#venue-hall').selectOption('东2');
    await settings.click();
    assert.equal(await field(page,'start'+artist.day).inputValue(),'东7');
    await close(page);
    await act(page,'map-zoom',1).click();await act(page,'map-zoom',-1).click();
    await fromList(artist);await act(dlg(page),'map-circle').click();await page.locator('.route-map').waitFor();
    await nav(page,'circles');
    await act(page,'circle-new').click();await field(page,'name').fill('local-delete-fixture');await submit(page,'circle');await close(page);
    await page.locator('#query').fill('local-delete-fixture');await act(page.locator('#rows'),'circle-open').click();
    await act(dlg(page),'product','new').click();await field(page,'name').fill('見本');await submit(page,'product');
    await act(dlg(page),'plan-edit').click();await act(dlg(page),'product-delete').click();
    assert.equal(await dlg(page).locator('.plan-item').count(),0);
    await act(dlg(page),'circle-delete').click();await dlg(page).waitFor({state:'hidden'});
    assert.equal(await page.locator('#rows .circle-entry').count(),0);
    assert.ok(!JSON.stringify(server.writes).includes('local only'));
    assert.deepEqual(errors,[]);assert.deepEqual(server.errors,[]);
    console.log(engine.name()+': uploaded images, inventory/zoom, shared price conflict, public menu reuse, private notes, GPS, print, booth hours, skip/restore and map controls passed.');
  } catch(e) {console.error((await dlg(page).allInnerTexts()).join('').slice(-800),await page.locator('#toast').allInnerTexts());throw e;}
  finally{await browser.close();await server.close();}
}

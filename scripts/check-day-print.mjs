// Keep print capture separate from the click. Mobile browsers may snapshot the page after print() returns.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {act,dlg,field,submit,nav,close} from './replay/ui.mjs';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const site='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173)+'/?event=C109&lang=en';
for (const engine of [chromium,webkit]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
    page.setDefaultTimeout(7000);
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'standalone',{value:true});
      window.printCalls=0;
      window.print=()=>{ window.printCalls++; };
    });
    await page.goto(site);
    await act(page,'circle-new').click();
    await field(page,'name').fill('Fixture Studio');
    await field(page,'priority').selectOption('must');
    await field(page,'hall').selectOption('东1');
    await field(page,'booth').fill('ア-14a');
    await submit(page,'circle');
    await act(page.locator('#rows'),'circle-open').click();
    await act(dlg(page),'product','new').click();
    await field(page,'name').fill('Sample Book');
    await field(page,'price').fill('750');
    await field(page,'qty').fill('2');
    await submit(page,'product');
    await close(page);
    await nav(page,'route');
    await act(page,'outing-export').click();
    const preview=dlg(page).locator('.outing-sheet'),paper=page.locator('#printed-day-plan');
    const expected=await preview.textContent();
    assert.match(expected,/Fixture Studio/);
    assert.match(expected,/Sample Book/);
    const labels=['¥750 × 2 = ¥1,500','Remaining total ¥1,500'];
    for (const label of labels) assert.ok(expected.includes(label));
    const budget=await preview.locator('section').filter({hasText:'Estimated remaining costs'}).innerText();
    assert.ok(budget.includes('¥1,500') && !budget.includes('¥3,000'));
    for (const n of [1,2]) {
      await act(dlg(page),'outing-print').click();
      await page.waitForFunction(n=>window.printCalls===n,n);
      await page.emulateMedia({media:'print'});
      assert.equal(await paper.count(),1);
      assert.equal(await paper.isVisible(),true);
      assert.equal(await paper.textContent(),expected);
      assert.equal(await page.locator('#app').isVisible(),false);
      assert.ok(await paper.locator('.outing-floor').evaluateAll(images=>images.length && images.every(i=>i.complete && i.naturalWidth)));
      if (engine===chromium) {
        const pdf=await page.pdf({format:'A4'});
        assert.ok(/\/Subtype\s*\/Image\b/.test(pdf.toString('latin1')),'PDF should contain the map');
      }
      await page.emulateMedia({media:'screen'});
      assert.equal(await paper.isVisible(),false);
    }
    await page.evaluate(()=>{
      const ctx=CanvasRenderingContext2D.prototype, draw=ctx.fillText;
      window.pngText=[];
      ctx.fillText=function(value,...args){window.pngText.push(value);return draw.call(this,value,...args);};
    });
    const png=page.waitForEvent('download');
    await act(dlg(page),'outing-png').click();
    assert.equal((await readFile(await (await png).path())).subarray(1,4).toString(),'PNG');
    const drawn=await page.evaluate(()=>window.pngText);
    for (const label of labels) assert.ok(drawn.includes(label));
    await close(page);
    await paper.waitFor({state:'detached'});
    console.log(engine.name()+': delayed print, maps, retry, PNG, and preview cleanup passed');
  } finally { await browser.close(); }
}

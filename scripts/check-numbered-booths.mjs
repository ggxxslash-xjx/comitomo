import assert from 'node:assert/strict';
const {webkit,chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin='http://127.0.0.1:'+(process.env.COMIKE_PORT || 4173);
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/api/**',async route=>{
      const path=new URL(route.request().url()).pathname;
      if (path==='/api/capabilities') return route.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}});
      if (path==='/api/personal/placement') return route.fulfill({json:{status:'found',circleName:'Sample shop',
        placement:{hall:'西4',booth:'1271',day:0},source:'https://x.com/fixture_shop/status/1234567890123456789'}});
      errors.push(path);
      return route.abort();
    });
    await page.goto(origin+'/?event=C109&lang=en');
    await page.locator('.edition-circle-tools [data-action=x-discover]').click();
    await page.locator('[name=account]').fill('@fixture_shop');
    await page.locator('[data-form=x-discover] [type=submit]').click();
    const preview=page.locator('[data-form=x-discover-confirm]');
    assert.equal(await preview.locator('[name=day]').inputValue(),'0');
    assert.equal(await preview.locator('[name=hall]').inputValue(),'西4');
    assert.equal(await preview.locator('[name=booth]').inputValue(),'1271');
    await preview.locator('[name=day]').selectOption('2');
    await preview.locator('[type=submit]').click();
    await page.locator('#rows [data-action=circle-open]').first().click();
    const form=page.locator('[data-form=circle]');
    await form.locator('[name=booth]').fill('２４１１');
    assert.equal(await form.locator('[name=hall]').inputValue(),'南4');
    await form.locator('[name=booth]').fill('1271');
    assert.equal(await form.locator('[name=hall]').inputValue(),'西4');
    await form.locator('[type=submit]').click();
    await page.locator('.mobile-nav [data-id=route]').click();
    const view=page.locator('.venue-viewport[data-hall="西4"]');
    await view.locator('.venue-marker').waitFor();
    assert.ok(await view.locator('.venue-route-line').count());
    assert.match(await page.locator('.venue-stops').innerText(),/1271/);
    await view.locator('image').evaluate(async el=>{
      const img=new Image();
      img.src=el.href.baseVal;
      await img.decode();
    });
    await page.locator('#venue-hall').selectOption('all');
    await page.locator('.venue-overview').waitFor();
    await page.locator('#venue-hall').selectOption('西4');
    await view.locator('.venue-marker').waitFor();
    await page.locator('[data-action=outing-export]').first().click();
    assert.match(await page.locator('.outing-sheet').innerText(),/1271/);
    const download=page.waitForEvent('download');
    await page.locator('[data-action=outing-png]').click();
    assert.equal(await (await download).failure(),null);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'numbered booth review, map, PNG OK');
  } finally { await browser.close(); }
}

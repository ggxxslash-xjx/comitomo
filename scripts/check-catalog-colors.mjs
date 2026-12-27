import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const site='http://127.0.0.1:'+process.env.COMIKE_PORT+'/?event=C109&lang=en';
const row=(id,color,name)=>{
  const cells=Array(26).fill('');
  Object.assign(cells,{0:'Circle',1:id,2:color,5:'火',6:'東',7:'ア',8:id,10:name,14:'https://x.com/test_color_'+id});
  return cells.join(',');
};
const csv=['Header,ComicMarketCD-ROMCatalog,ComicMarket109,UTF-8,Web 1.109.1',
  'Color,1,FF0000,FF0000,Red','Color,2,0000FF,0000FF,Blue',
  row(11,1,'Red One'),row(12,2,'Blue'),row(13,0,'Plain'),row(14,1,'Red Two')].join('\r\n');
for (const engine of [webkit,chromium]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
    page.setDefaultTimeout(7000);
    const calls=[];
    await page.route('**/api/**',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/api/capabilities') return route.fulfill({json:{viewer:{id:'local',local:true,paid:true},x:true}});
      if(path!=='/api/personal/artwork') return route.abort();
      calls.push(route.request().postDataJSON().account);
      return route.fulfill({json:{account:calls.at(-1),noUpdates:true}});
    });
    await page.goto(site);
    const preview=page.locator('[data-form=catalog-confirm]');
    const submit=preview.locator('[type=submit]');
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles);
    async function open(text=csv){
      await page.locator('.edition-circle-tools [data-action=import]').click();
      await page.locator('dialog [name=file]').setInputFiles({name:'favorites.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
      await page.locator('[data-form=catalog] [type=submit]').click();
      await preview.waitFor();
    }
    const red=preview.locator('[name=include0]'),blue=preview.locator('[name=include1]');
    const all=preview.locator('[name=all-colors]');
    const names=()=>preview.locator('.catalog-preview strong').allTextContents();
    await open();
    assert.equal(await submit.isDisabled(),true);
    assert.deepEqual(await names(),[]);
    assert.equal(await preview.locator('.catalog-color svg circle').first().getAttribute('fill'),'#ff0000');
    await all.check();
    assert.deepEqual(await names(),['Red One','Blue','Plain','Red Two']);
    await all.uncheck();
    await red.check();
    assert.deepEqual(await names(),['Red One','Red Two']);
    await red.uncheck();
    assert.equal(await submit.isDisabled(),true);
    await preview.locator('[name=color0]').selectOption('must');
    assert.equal(await red.isChecked(),true);
    assert.match(await submit.innerText(),/2\/4/);
    assert.equal(calls.length,0);
    await submit.click();
    await preview.waitFor({state:'hidden'});
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles.every(c=>c.artworkCheckedAt));
    const original=await saved();
    assert.deepEqual(original.map(c=>[c.name,c.priority]),[['Red One','must'],['Red Two','must']]);
    assert.deepEqual(calls.sort(),['test_color_11','test_color_14']);
    await page.reload();
    await open(csv.replace('東','西'));
    assert.equal(await preview.locator('[name=color0]').inputValue(),'must');
    assert.equal(await red.isChecked(),false);
    await blue.check();
    await preview.locator('[name=overwrite-labels]').check();
    assert.deepEqual(await names(),['Blue']);
    await submit.click();
    await preview.waitFor({state:'hidden'});
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('comike-together-v1')).local.circles.every(c=>c.artworkCheckedAt));
    const next=await saved();
    assert.deepEqual(next.slice(0,2),original);
    assert.deepEqual(next.map(c=>c.name),['Red One','Red Two','Blue']);
    assert.deepEqual(calls.slice(2),['test_color_12']);
    await open('Circle,Date,Booth,Color\nA,12/29,東1 ア-11a,red\nB,12/29,東1 ア-12a,blue\nOther,12/29,東1 ア-13a,');
    await preview.locator('.catalog-color').filter({hasText:'No color'}).locator('input').check();
    assert.deepEqual(await names(),['Other']);
    await submit.click();
    await preview.waitFor({state:'hidden'});
    assert.deepEqual((await saved()).map(c=>c.name),['Red One','Red Two','Blue','Other']);
    console.log(engine.name(),'CSV color selection, priority, uncolored rows, reimport and scoped lookups passed');
  } finally {await browser.close();}
}
